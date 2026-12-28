import { UsageSettings } from "./usage/UsageSettings";
import { PartySettings } from "./party/PartySettings";
import { EmojiSettings } from "./emoji/EmojiSettings";
import { DiagnosticsSettings } from "./DiagnosticsSettings";
import { useGameSizing, type GameSizing } from "./game-sizing/GameSizing";
import { DisplaySettings } from "./game-sizing/DisplaySettings";
import { UpdateSettings } from "./updates/UpdateSettings";
import { emitTo } from "@tauri-apps/api/event";
import { bannerContrast } from "./social/banner-color";
import { KeyBindingEditor } from "./KeyBindingEditor";
import { VoiceSettings } from "./voice/VoiceSettings";
import { capabilities } from "./platform";
import { MediaCacheControls } from "./social/MediaCacheControls";
import type { MediaSession } from "./social/media";
import { MotionControls } from "./MotionControls";
import { useEffect, useRef, useState } from "react";
import { useLayoutEffectSafe } from "./use-layout-effect";
import { AvatarPicker } from "./AvatarPicker";
import { useNativeWindow } from "./native/windows";
import type { PerformanceSettings } from "../domain/performance";
import { PhraseSettings } from "./PhraseSettings";
import { CacheSettings } from "./CacheSettings";
import { AchievementGallery } from "./Achievements";
import { AiChatSettings, AiProviderSettings } from "./AiSettings";
import type {
  AiProviderSettings as ProviderSettings,
  CompanionConfig,
} from "../domain/companion";
import type { AiConfig } from "./ai-config";
import { enableNotifications } from "./notifications";
import { ThemeControl } from "./ThemeControl";
import { Panel, SearchField, Select, Slider, Switch } from "./ui/Controls";
import { searchSettingsSections } from "./settings-search";
import { DrawingLibrariesSettings } from "./drawguess/DrawingLibrariesSettings";
import type { Preferences } from "./preferences";
import type { AppCommand } from "./commands";

export function Settings({
  open,
  onOpenChange,
  preferences,
  onChange,
  commands,
  onBind,
  onError,
  canConfigureAI = true,
  roomPerformance,
  mediaSession,
  initialSection = "外观",
  sizing: suppliedSizing,
  onTestAchievement,
  showLlm = true,
  companion,
  onCompanionChange,
  onSaveAiConfig,
  onTestAiConfig,
  onClearAiConfig,
  aiConnectionAvailable = false,
}: {
  sizing?: GameSizing;
  initialSection?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preferences: Preferences;
  onChange: (preferences: Preferences) => void;
  commands: AppCommand[];
  canConfigureAI?: boolean;
  roomPerformance?: PerformanceSettings;
  mediaSession?: MediaSession;
  onError: (message: string) => void;
  onBind: (id: string, binding: string) => Promise<void>;
  onTestAchievement?: () => void;
  showLlm?: boolean;
  companion?: {
    config: CompanionConfig;
    status: {
      enabled: boolean;
      name: string;
      avatar: string;
      configured: boolean;
      available: boolean;
    };
  };
  onCompanionChange?: (config: CompanionConfig) => void;
  onSaveAiConfig?: (config: AiConfig) => Promise<string>;
  onClearAiConfig?: (provider: ProviderSettings) => Promise<string>;
  aiConnectionAvailable?: boolean;
  onTestAiConfig?: (config: AiConfig) => Promise<string>;
}) {
  const localSizing = useGameSizing();
  const sizing = suppliedSizing ?? localSizing;
  const [section, setSection] = useState(initialSection);
  const [search, setSearch] = useState("");
  useEffect(() => {
    if (open) {
      setSection(initialSection);
      setSearch("");
    }
  }, [open, initialSection]);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffectSafe(() => {
    const node = body.current;
    if (!open || !node) return;
    node.scrollTop = 0;
    if (!node.animate || !preferences.motion || !window.matchMedia?.("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    const animation = node.animate(
      [{ opacity: 0.75, translate: "0 4px" }, { opacity: 1, translate: "0 0" }],
      { duration: 160, easing: "cubic-bezier(.2,.7,.2,1)" },
    );
    return () => animation.cancel();
  }, [section, open]);
  const detached = useNativeWindow(
    "settings",
    open,
    {
      view: "settings",
      preferences,
      commands: commands.map(({ id, title, binding, scope }) => ({
        id,
        title,
        binding,
        scope,
      })),
      canConfigureAI,
      aiConnectionAvailable,
      roomPerformance,
      mediaSession,
      initialSection,
      sizing,
      companion,
    },
    (intent) => {
      if (intent.type === "close") onOpenChange(false);
      if (intent.type === "preferences") onChange(intent.preferences);
      if (intent.type === "achievement-test") onTestAchievement?.();
      if (intent.type === "companion") onCompanionChange?.(intent.config);
      if (
        intent.type === "ai-provider" ||
        intent.type === "ai-test" ||
        intent.type === "ai-clear"
      ) {
        void Promise.resolve()
          .then(() => {
            const operation =
              intent.type === "ai-provider"
                ? onSaveAiConfig?.(intent.config)
                : intent.type === "ai-test"
                  ? onTestAiConfig?.(intent.config)
                  : onClearAiConfig?.(intent.provider);
            if (!operation) throw new Error("主窗口当前不可执行此 AI 操作");
            return operation;
          })
          .then((message) =>
            emitTo("aux-settings", "ai-result", {
              request: intent.request,
              ok: true,
              message,
            }),
          )
          .catch((error) =>
            emitTo("aux-settings", "ai-result", {
              request: intent.request,
              ok: false,
              message: error instanceof Error ? error.message : "AI 操作失败",
            }),
          );
      }
      if (intent.type === "binding")
        void onBind(intent.id, intent.binding)
          .then(() =>
            emitTo("aux-settings", "binding-result", {
              request: intent.request,
            }),
          )
          .catch((error) =>
            emitTo("aux-settings", "binding-result", {
              request: intent.request,
              error: error instanceof Error ? error.message : String(error),
            }),
          )
          .catch((error) => onError(String(error)));
      if (intent.type === "error") onError(intent.message);
    },
  );
  if (detached) return null;
  const performance = canConfigureAI
    ? preferences.performance
    : roomPerformance || preferences.performance;
  const desktop = capabilities.desktop;
  const visibleSections = searchSettingsSections(
    search,
    desktop,
    capabilities.voice,
    showLlm,
  );
  const searchEmpty = !!search.trim() && !visibleSections.length;
  const changeSearch = (value: string) => {
    setSearch(value);
    const matches = searchSettingsSections(
      value,
      desktop,
      capabilities.voice,
      showLlm,
    );
    if (
      value.trim() &&
      matches.length &&
      !matches.some((item) => item.label === section)
    )
      setSection(matches[0].label);
  };
  return (
    <Panel
      className="settings-panel"
      title="设置"
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="settings-search" role="search">
        <SearchField
          label="搜索设置"
          type="search"
          value={search}
          onClear={() => changeSearch("")}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !search || event.nativeEvent.isComposing) return;
            event.stopPropagation();
            event.preventDefault();
            changeSearch("");
          }}
          onChange={(event) => changeSearch(event.target.value)}
        />
      </div>
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="设置分组">
          {visibleSections.map(({ label }) => (
            <button
              key={label}
              aria-pressed={section === label}
              onClick={() => setSection(label)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div
          ref={body}
          className={`settings-body ${section === "成就" ? "achievement-settings-body" : ""}`}
          data-search-empty={searchEmpty ? "true" : "false"}
        >
          {searchEmpty && (
            <div className="settings-search-empty" role="status">
              没有匹配的设置
            </div>
          )}
          {section === "使用统计" && capabilities.desktop && <UsageSettings />}
          {section === "声音与语音" && capabilities.voice && (
            <VoiceSettings
              value={preferences.voice}
              onChange={(voice) => onChange({ ...preferences, voice })}
            />
          )}
          {section === "界面显示" && (
            <DisplaySettings
              preferences={preferences}
              info={sizing}
              onChange={onChange}
            />
          )}
          <section hidden={section !== "外观"} className="settings-section">
            <h3>外观</h3>
            <ThemeControl
              value={preferences.theme}
              onChange={(theme) => onChange({ ...preferences, theme })}
            />
            <Switch
              label="进入对局后自动沉浸"
              checked={preferences.fullscreenTable}
              onCheckedChange={(fullscreenTable) =>
                onChange({ ...preferences, fullscreenTable })
              }
            />
            <MotionControls
              preferences={preferences}
              onChange={(motion) => onChange({ ...preferences, ...motion })}
            />
            <Switch
              label="大厅切换动画"
              checked={preferences.lobbySwitchMotion}
              onCheckedChange={(lobbySwitchMotion) =>
                onChange({ ...preferences, lobbySwitchMotion })
              }
            />
            {capabilities.desktop && (
              <EmojiSettings proxy={preferences.network.proxyUrl} />
            )}
            <AvatarPicker
              value={preferences.avatar}
              onChange={(avatar) => onChange({ ...preferences, avatar })}
            />
            <Switch
              label="显示聊天侧栏"
              checked={preferences.chatVisible}
              onCheckedChange={(chatVisible) =>
                onChange({ ...preferences, chatVisible })
              }
            />
          </section>
          <section
            hidden={section !== "消息与互动"}
            className="settings-section"
          >
            <h3>消息与互动</h3>
            <PartySettings preferences={preferences} onChange={onChange} />
            <Switch
              label="本机显示横幅与全屏表情"
              checked={preferences.bannerDisplay}
              onCheckedChange={(bannerDisplay) =>
                onChange({ ...preferences, bannerDisplay })
              }
            />
            <label className="banner-color-setting">
              默认横幅文字颜色
              <input
                type="color"
                aria-label="默认横幅文字颜色"
                value={preferences.bannerColor}
                onChange={(event) =>
                  onChange({ ...preferences, bannerColor: event.target.value })
                }
              />
              <strong
                style={{
                  color: preferences.bannerColor,
                  textShadow: `0 1px 2px ${bannerContrast(preferences.bannerColor)}`,
                }}
              >
                好牌！
              </strong>
            </label>
            <Switch
              label="回合与结算提示音"
              checked={preferences.turnSound}
              onCheckedChange={(turnSound) =>
                onChange({ ...preferences, turnSound })
              }
            />
            <label>
              音效音量 · {Math.round(preferences.soundVolume * 100)}%
              <Slider
                aria-label="音效音量"
                min={0}
                max={1}
                step={0.001}
                value={preferences.soundVolume}
                onValueChange={(soundVolume) =>
                  onChange({ ...preferences, soundVolume })
                }
              />
            </label>
            <Switch
              label="牌桌音效"
              checked={preferences.tableSound}
              onCheckedChange={(tableSound) =>
                onChange({ ...preferences, tableSound })
              }
            />
            <Switch
              label="台球音效"
              checked={preferences.poolSound}
              onCheckedChange={(poolSound) =>
                onChange({ ...preferences, poolSound })
              }
            />
            <Switch
              label="消息提示音"
              checked={preferences.messageSound}
              onCheckedChange={(messageSound) =>
                onChange({ ...preferences, messageSound })
              }
            />
            <Switch
              label="桌面系统通知"
              checked={preferences.systemNotifications}
              onCheckedChange={async (enabled) => {
                const granted = enabled ? await enableNotifications() : false;
                onChange({ ...preferences, systemNotifications: granted });
              }}
            />
            <Switch
              label="成就舞台动画"
              checked={preferences.achievementStage}
              onCheckedChange={(achievementStage) =>
                onChange({ ...preferences, achievementStage })
              }
            />
            <Switch
              label="向房间广播成就"
              checked={preferences.shareAchievements}
              onCheckedChange={(shareAchievements) =>
                onChange({ ...preferences, shareAchievements })
              }
            />
            <Switch
              label="显示头像互动"
              checked={preferences.interactions}
              onCheckedChange={(interactions) =>
                onChange({ ...preferences, interactions })
              }
            />
            <Switch
              label="互动音效"
              checked={preferences.interactionSound}
              onCheckedChange={(interactionSound) =>
                onChange({ ...preferences, interactionSound })
              }
            />
          </section>
          {capabilities.updater && section === "软件更新" && (
            <UpdateSettings
              preferences={preferences.updates}
              onChange={(updates) => onChange({ ...preferences, updates })}
            />
          )}
          {capabilities.desktop && section === "软件日志" && (
            <DiagnosticsSettings />
          )}
          <section hidden={section !== "联机"} className="settings-section">
            <h3>联机</h3>
            {capabilities.hosting && (
              <Switch
                label="自动创建临时公网入口"
                checked={preferences.network.temporary}
                onCheckedChange={(temporary) =>
                  onChange({
                    ...preferences,
                    network: { ...preferences.network, temporary },
                  })
                }
              />
            )}
            {capabilities.hosting && (
              <>
                <Switch
                  label="直连失败后尝试代理开房"
                  checked={preferences.network.proxyFallback}
                  onCheckedChange={(proxyFallback) =>
                    onChange({
                      ...preferences,
                      network: { ...preferences.network, proxyFallback },
                    })
                  }
                />
                <label className="setting-row">
                  HTTP 代理地址
                  <input
                    aria-label="公网开房代理地址"
                    value={preferences.network.proxyUrl}
                    placeholder="http://127.0.0.1:7897"
                    onChange={(event) =>
                      onChange({
                        ...preferences,
                        network: {
                          ...preferences.network,
                          proxyUrl: event.target.value,
                        },
                      })
                    }
                  />
                </label>
                <Switch
                  label="显示局域网调试开房"
                  checked={preferences.network.showLanDebug}
                  onCheckedChange={(showLanDebug) =>
                    onChange({
                      ...preferences,
                      network: { ...preferences.network, showLanDebug },
                    })
                  }
                />
              </>
            )}
            <label className="setting-row">
              自定义房间服务地址
              <input
                aria-label="自定义房间服务地址"
                value={preferences.network.service}
                placeholder="使用默认房间服务"
                onChange={(event) =>
                  onChange({
                    ...preferences,
                    network: {
                      ...preferences.network,
                      service: event.target.value,
                    },
                  })
                }
              />
            </label>
          </section>
          <section hidden={section !== "AI 计算"} className="settings-section">
            <h3>AI 计算</h3>
            <label className="setting-row">
              CPU 加速
              <Select
                aria-label="CPU加速模式"
                value={performance.mode}
                disabled={!canConfigureAI}
                onValueChange={(mode) =>
                  onChange({
                    ...preferences,
                    performance: {
                      ...preferences.performance,
                      mode: mode as Preferences["performance"]["mode"],
                    },
                  })
                }
              >
                <option value="auto">自动</option>
                <option value="single">单线程</option>
                <option value="multi">多线程</option>
              </Select>
            </label>
            {performance.mode === "multi" && canConfigureAI && (
              <label>
                线程上限 · {preferences.performance.threads}
                <Slider
                  aria-label="AI线程上限"
                  min={1}
                  max={32}
                  step={1}
                  value={preferences.performance.threads}
                  onValueChange={(threads) =>
                    onChange({
                      ...preferences,
                      performance: { ...preferences.performance, threads },
                    })
                  }
                />
              </label>
            )}
            <Switch
              label="显示计算详情"
              checked={preferences.computeDetails}
              onCheckedChange={(computeDetails) =>
                onChange({ ...preferences, computeDetails })
              }
            />
            <Switch
              label="显示 AI 性能测试"
              checked={preferences.benchmarkVisible}
              onCheckedChange={(benchmarkVisible) =>
                onChange({ ...preferences, benchmarkVisible })
              }
            />
            <p className="muted">联机由房主电脑计算。当前策略使用 CPU 搜索。</p>
            <Switch
              label={canConfigureAI ? "记录并显示策略审核" : "显示策略审核"}
              checked={preferences.auditVisible}
              onCheckedChange={(auditVisible) =>
                onChange({ ...preferences, auditVisible })
              }
            />
          </section>
          {showLlm && (
          <section hidden={section !== "接入 AI"} className="settings-section">
            <h3>接入 AI</h3>
            {onSaveAiConfig ? (
              <AiProviderSettings
                fallbackProvider={companion?.config.provider}
                status={companion?.status}
                onSaveProvider={onSaveAiConfig}
                onTestProvider={
                  aiConnectionAvailable ? onTestAiConfig : undefined
                }
                onClearProvider={onClearAiConfig}
                onError={onError}
              />
            ) : (
              <p className="muted">进入房间后配置 AI。</p>
            )}
            {companion && onCompanionChange && canConfigureAI ? (
              <AiChatSettings
                config={companion.config}
                status={companion.status}
                onChange={onCompanionChange}
              />
            ) : (
              <p className="muted">
                {canConfigureAI
                  ? "进入房间后可启用 AI 聊天。"
                  : "只有房主可以配置 AI 聊天。"}
              </p>
            )}
          </section>
          )}
          <div hidden={section !== "常用语"}>
            <PhraseSettings
              groups={preferences.phraseGroups}
              onChange={(phraseGroups) =>
                onChange({ ...preferences, phraseGroups })
              }
              onError={onError}
            />
          </div>
          {section === "成就" && (
            <AchievementGallery onTestToast={onTestAchievement} />
          )}
          <div hidden={section !== "数据"}>
            <DrawingLibrariesSettings />
            {mediaSession?.endpoint && (
              <MediaCacheControls session={mediaSession} onError={onError} />
            )}
            <CacheSettings
              onError={onError}
              onAuditCleared={() =>
                onChange({ ...preferences, auditVisible: false })
              }
            />
          </div>
          <section hidden={section !== "快捷键"} className="settings-section">
            <h3>快捷键</h3>
            <p className="muted">
              点击组合键后按下新快捷键。聊天输入时不会触发游戏操作。
            </p>
            {Object.entries({
              应用: commands.filter(
                (command) =>
                  command.scope === "global" &&
                  !command.id.startsWith("voice."),
              ),
              语音: commands.filter((command) =>
                command.id.startsWith("voice."),
              ),
              当前游戏: commands.filter(
                (command) => command.scope !== "global",
              ),
            })
              .filter(([, entries]) => entries.length)
              .map(([title, entries]) => (
                <section className="shortcut-group" key={title}>
                  <h4>{title}</h4>
                  {entries.map((command) => (
                    <div className="setting-row" key={command.id}>
                      <span>{command.title}</span>
                      <KeyBindingEditor
                        command={command}
                        commands={commands}
                        onBind={onBind}
                      />
                    </div>
                  ))}
                </section>
              ))}
          </section>
        </div>
      </div>
    </Panel>
  );
}

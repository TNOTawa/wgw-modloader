(function() {
    var MOD_ID = 'hello-world';
    var SECTION_ID = 'hello-world.general';
    var storage = null;
    var hasShownInSession = false;

    function toBoolean(value, defaultValue) {
        if (typeof value === 'boolean') return value;
        if (typeof value === 'string') {
            var normalized = value.trim().toLowerCase();
            if (normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'on') return true;
            if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === 'off') return false;
        }
        return defaultValue;
    }

    function toPositiveInt(value, defaultValue) {
        var parsed = parseInt(value, 10);
        if (!Number.isFinite(parsed) || parsed <= 0) {
            return defaultValue;
        }
        return parsed;
    }

    function getConfigSettings() {
        var config = window.WGWModLoader.getConfig();
        var settings = config && config.settings && config.settings[MOD_ID];
        if (!settings || typeof settings !== 'object') {
            settings = {};
        }
        return settings;
    }

    function getEffectiveSettings() {
        var manifestSettings = null;
        var mods = window.WGWModLoader.getMods();
        for (var i = 0; i < mods.length; i++) {
            if (mods[i] && mods[i].id === MOD_ID) {
                manifestSettings = mods[i].settings || null;
                break;
            }
        }

        var configSettings = getConfigSettings();
        var merged = {};
        var source = manifestSettings && typeof manifestSettings === 'object' ? manifestSettings : {};
        var key;

        for (key in source) {
            if (Object.prototype.hasOwnProperty.call(source, key)) {
                merged[key] = source[key];
            }
        }

        for (key in configSettings) {
            if (Object.prototype.hasOwnProperty.call(configSettings, key)) {
                merged[key] = configSettings[key];
            }
        }

        return {
            enabled: toBoolean(merged.enabled, true),
            message: typeof merged.message === 'string' && merged.message.trim() ? merged.message.trim() : 'Hello,world',
            duration: toPositiveInt(merged.duration, 5000),
            useNativeDialog: toBoolean(merged.useNativeDialog, true),
            useNotificationFallback: toBoolean(merged.useNotificationFallback, true),
            showOnlyOncePerSession: toBoolean(merged.showOnlyOncePerSession, false),
            autoOpenSettingsTip: toBoolean(merged.autoOpenSettingsTip, true)
        };
    }

    function registerSettings() {
        window.WGWModLoader.registerSettings({
            modId: MOD_ID,
            sectionId: SECTION_ID,
            sectionName: 'Hello,world 设置',
            items: [
                {
                    key: 'enabled',
                    type: 'text',
                    label: '启用模组',
                    description: '支持 true/false，关闭后将不再弹出提示。',
                    value: String(getEffectiveSettings().enabled),
                    placeholder: 'true'
                },
                {
                    key: 'message',
                    type: 'text',
                    label: '弹窗文本',
                    description: '启动游戏后展示的主消息内容。',
                    value: getEffectiveSettings().message,
                    placeholder: 'Hello,world'
                },
                {
                    key: 'duration',
                    type: 'text',
                    label: '通知持续时间（毫秒）',
                    description: '用于右上角通知样式的显示时长。',
                    value: String(getEffectiveSettings().duration),
                    placeholder: '5000'
                },
                {
                    key: 'useNativeDialog',
                    type: 'text',
                    label: '优先使用原生 alert',
                    description: '支持 true/false，启用后优先尝试使用浏览器原生弹窗。',
                    value: String(getEffectiveSettings().useNativeDialog),
                    placeholder: 'true'
                },
                {
                    key: 'useNotificationFallback',
                    type: 'text',
                    label: '启用通知回退',
                    description: '支持 true/false，原生弹窗失败时显示右上角通知。',
                    value: String(getEffectiveSettings().useNotificationFallback),
                    placeholder: 'true'
                },
                {
                    key: 'showOnlyOncePerSession',
                    type: 'text',
                    label: '每次启动仅显示一次',
                    description: '支持 true/false，防止页面重建时重复弹出。',
                    value: String(getEffectiveSettings().showOnlyOncePerSession),
                    placeholder: 'false'
                },
                {
                    key: 'autoOpenSettingsTip',
                    type: 'text',
                    label: '首次加载显示设置提示',
                    description: '支持 true/false，首次注入时显示配置入口提示。',
                    value: String(getEffectiveSettings().autoOpenSettingsTip),
                    placeholder: 'true'
                }
            ]
        });
    }

    function ensureStorage() {
        if (!storage && window.WGWModLoader.createStorage) {
            storage = window.WGWModLoader.createStorage(MOD_ID);
        }
        return storage;
    }

    function showFallbackNotification(message, duration) {
        try {
            window.WGWModLoader.showNotification(message, duration);
            return true;
        } catch (error) {
            console.error('[Hello,world] 通知显示失败:', error);
            return false;
        }
    }

    function showHelloWorld() {
        var settings = getEffectiveSettings();
        if (!settings.enabled) {
            console.log('[Hello,world] 模组已禁用');
            return;
        }

        if (settings.showOnlyOncePerSession && hasShownInSession) {
            console.log('[Hello,world] 当前会话已显示过提示');
            return;
        }

        var store = ensureStorage();
        if (settings.showOnlyOncePerSession && store && store.get('shownInSession')) {
            hasShownInSession = true;
            console.log('[Hello,world] 存储中已标记本次会话展示过');
            return;
        }

        var displayed = false;
        if (settings.useNativeDialog && typeof window.alert === 'function') {
            try {
                window.alert(settings.message);
                displayed = true;
            } catch (error) {
                console.error('[Hello,world] 原生 alert 调用失败:', error);
            }
        }

        if (!displayed && settings.useNotificationFallback) {
            displayed = showFallbackNotification(settings.message, settings.duration);
        }

        if (displayed) {
            hasShownInSession = true;
            if (store) {
                store.set('shownInSession', true);
            }
        }
    }

    function resetSessionMarker() {
        hasShownInSession = false;
        var store = ensureStorage();
        if (store) {
            store.remove('shownInSession');
        }
    }

    function showFirstLoadTip() {
        var settings = getEffectiveSettings();
        if (!settings.autoOpenSettingsTip) {
            return;
        }

        var store = ensureStorage();
        if (store && store.get('settingsTipShown')) {
            return;
        }

        showFallbackNotification('Hello,world 模组已加载，可在“模组”面板中修改全部配置项。', 4500);
        if (store) {
            store.set('settingsTipShown', true);
        }
    }

    registerSettings();
    resetSessionMarker();

    window.WGWModLoader.on('config-changed', function() {
        console.log('[Hello,world] 检测到配置变更');
    });

    window.WGWModLoader.on('ready', function() {
        showFirstLoadTip();
        setTimeout(function() {
            showHelloWorld();
        }, 1200);
    });
})();

// ========== WGW ModLoader 渲染层 ==========
// 此脚本由核心层在运行时读取，通过 executeJavaScript 注入到渲染进程
// 职责：持久化 UI、提供 Mod API、管理生命周期

// ============ ModLoader API ============

window.WGWModLoader = (function() {
    var info = window.__wgw_modloader || {
        version: '1.0.0',
        mods: [],
        settings: {},
        config: {},
        settingDefinitions: [],
        ipcPrefix: ''
    };
    var eventHandlers = {};
    var isReady = false;

    function cloneValue(value) {
        try {
            return JSON.parse(JSON.stringify(value));
        } catch (e) {
            return value;
        }
    }

    function ensureConfigShape() {
        if (!info.config || typeof info.config !== 'object') {
            info.config = {};
        }
        if (!info.config.paths || typeof info.config.paths !== 'object') {
            info.config.paths = {};
        }
        if (!info.config.settings || typeof info.config.settings !== 'object') {
            info.config.settings = {};
        }
        if (!info.settings || typeof info.settings !== 'object') {
            info.settings = info.config.settings;
        }
    }

    function sendBridgeMessage(payload) {
        try {
            if (!info.ipcPrefix) return false;
            console.log(info.ipcPrefix + JSON.stringify(payload));
            return true;
        } catch (e) {
            console.error('[WGW ModLoader] 发送桥接消息失败:', e);
            return false;
        }
    }

    function on(event, handler) {
        if (!eventHandlers[event]) eventHandlers[event] = [];
        eventHandlers[event].push(handler);
        if (event === 'ready' && isReady) {
            try {
                handler();
            } catch (e) {
                console.error('[WGW ModLoader] ready 回调执行失败:', e);
            }
        }
    }

    function off(event, handler) {
        if (!eventHandlers[event]) return;
        eventHandlers[event] = eventHandlers[event].filter(function(h) {
            return h !== handler;
        });
    }

    function emit(event, data) {
        var handlers = eventHandlers[event];
        if (!handlers) return;
        for (var i = 0; i < handlers.length; i++) {
            try {
                handlers[i](data);
            } catch (e) {
                console.error('[WGW ModLoader] 事件处理失败 (' + event + '):', e);
            }
        }
    }

    function waitForElement(selector, timeout) {
        timeout = timeout || 10000;
        return new Promise(function(resolve, reject) {
            var el = document.querySelector(selector);
            if (el) {
                resolve(el);
                return;
            }

            var timer = null;
            var observer = new MutationObserver(function() {
                el = document.querySelector(selector);
                if (el) {
                    observer.disconnect();
                    if (timer) clearTimeout(timer);
                    resolve(el);
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });

            timer = setTimeout(function() {
                observer.disconnect();
                reject(new Error('等待元素超时: ' + selector));
            }, timeout);
        });
    }

    function createStorage(modId) {
        var prefix = '__wgw_mod_' + modId + '_';
        return {
            get: function(key) {
                try {
                    var raw = localStorage.getItem(prefix + key);
                    return raw ? JSON.parse(raw) : null;
                } catch (e) {
                    return null;
                }
            },
            set: function(key, value) {
                try {
                    localStorage.setItem(prefix + key, JSON.stringify(value));
                } catch (e) {}
            },
            remove: function(key) {
                try {
                    localStorage.removeItem(prefix + key);
                } catch (e) {}
            }
        };
    }

    function getMods() {
        return Array.isArray(info.mods) ? info.mods : [];
    }

    function getConfig() {
        ensureConfigShape();
        return info.config;
    }

    function getSettingDefinitions() {
        return Array.isArray(info.settingDefinitions) ? info.settingDefinitions : [];
    }

    function saveConfigPatch(patch) {
        ensureConfigShape();
        if (!patch || typeof patch !== 'object') return false;

        sendBridgeMessage({
            type: 'save-config-patch',
            patch: patch
        });

        if (patch.paths && typeof patch.paths === 'object') {
            if (typeof patch.paths.modsDir === 'string') {
                info.config.paths.modsDir = patch.paths.modsDir;
            }
        }

        if (patch.settings && typeof patch.settings === 'object') {
            for (var key in patch.settings) {
                if (Object.prototype.hasOwnProperty.call(patch.settings, key)) {
                    info.config.settings[key] = patch.settings[key];
                }
            }
            info.settings = info.config.settings;
        }

        emit('config-changed', cloneValue(info.config));
        return true;
    }

    function updateRuntimeData(payload) {
        ensureConfigShape();
        payload = payload && typeof payload === 'object' ? payload : {};

        if (Array.isArray(payload.mods)) {
            info.mods = payload.mods.slice();
        }

        if (payload.config && typeof payload.config === 'object') {
            info.config = cloneValue(payload.config);
            info.settings = info.config.settings || {};
            ensureConfigShape();
        }

        if (Array.isArray(payload.settingDefinitions)) {
            info.settingDefinitions = payload.settingDefinitions.slice();
        }

        emit('runtime-data-updated', {
            mods: getMods(),
            config: getConfig(),
            settingDefinitions: getSettingDefinitions()
        });

        return true;
    }

    function refreshMods() {
        sendBridgeMessage({
            type: 'refresh-mods'
        });
        return true;
    }

    function reinjectRenderer() {
        sendBridgeMessage({
            type: 'reinject-renderer'
        });
        return true;
    }

    function registerSettings(definition) {
        if (!definition || typeof definition !== 'object') return false;
        info.settingDefinitions = getSettingDefinitions().concat([definition]);
        sendBridgeMessage({
            type: 'register-settings',
            definition: definition
        });
        emit('settings-registered', cloneValue(definition));
        return true;
    }

    function showNotification(message, duration) {
        duration = duration || 3000;
        var el = document.createElement('div');
        el.textContent = message;
        el.style.cssText = 'position:fixed;top:20px;right:20px;z-index:99999;'
            + 'background:rgba(0,0,0,0.85);color:#fff;padding:12px 20px;'
            + 'border-radius:8px;font-size:14px;pointer-events:none;'
            + 'transition:opacity 0.3s;opacity:0;';
        document.body.appendChild(el);
        requestAnimationFrame(function() {
            el.style.opacity = '1';
        });
        setTimeout(function() {
            el.style.opacity = '0';
            setTimeout(function() {
                el.remove();
            }, 300);
        }, duration);
    }

    ensureConfigShape();

    return {
        version: info.version,
        mods: getMods(),
        settings: info.settings || {},
        config: getConfig(),
        settingDefinitions: getSettingDefinitions(),
        on: on,
        off: off,
        emit: emit,
        waitForElement: waitForElement,
        createStorage: createStorage,
        showNotification: showNotification,
        getMods: getMods,
        getConfig: getConfig,
        getSettingDefinitions: getSettingDefinitions,
        saveConfigPatch: saveConfigPatch,
        updateRuntimeData: updateRuntimeData,
        refreshMods: refreshMods,
        reinjectRenderer: reinjectRenderer,
        registerSettings: registerSettings,
        _markReady: function() {
            isReady = true;
            emit('ready');
        }
    };
})();

// ============ 持久化 UI 系统 ============

(function() {
    var buttonCheckInterval = null;
    var domObserver = null;

    function escapeHtml(text) {
        var temp = document.createElement('div');
        temp.textContent = String(text == null ? '' : text);
        return temp.innerHTML;
    }

    function closePanel() {
        var panel = document.getElementById('wgw-modloader-panel');
        var overlay = document.getElementById('wgw-modloader-overlay');
        if (panel) panel.remove();
        if (overlay) overlay.remove();
    }

    function ensureOverlay() {
        var overlay = document.getElementById('wgw-modloader-overlay');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'wgw-modloader-overlay';
        overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;'
            + 'z-index:99998;background:rgba(0,0,0,0.3);';
        overlay.onclick = function() {
            closePanel();
        };
        document.body.appendChild(overlay);
        return overlay;
    }

    function createPanelShell() {
        closePanel();
        ensureOverlay();

        var panel = document.createElement('div');
        panel.id = 'wgw-modloader-panel';
        panel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);'
            + 'z-index:99999;background:rgba(0,0,0,0.92);color:#fff;'
            + 'border:1px solid rgba(255,255,255,0.15);border-radius:12px;'
            + 'padding:24px 28px 20px;width:720px;height:680px;box-sizing:border-box;'
            + 'display:flex;flex-direction:column;overflow:hidden;'
            + 'font-family:"Zpix","Zpix-v3.1.6",monospace;cursor:default;';

        var title = document.createElement('div');
        title.style.cssText = 'display:flex;align-items:flex-end;justify-content:flex-start;gap:6px;'
            + 'margin-bottom:14px;text-align:left;line-height:1.15;letter-spacing:0.5px;flex-wrap:wrap;';
        title.innerHTML = ''
            + '<span style="font-size:26px;color:#f8d24a;">模得</span>'
            + '<span style="font-size:24px;color:#ffffff;">加载器 - WGW </span>'
            + '<span style="font-size:24px;color:#f8d24a;">Mod</span>'
            + '<span style="font-size:24px;color:#ffffff;">Loader</span>'
            + '<span style="font-size:18px;color:rgba(255,255,255,0.72);margin-left:4px;">(v' + escapeHtml(window.WGWModLoader.version) + ')</span>';
        panel.appendChild(title);

        var subtitle = document.createElement('div');
        subtitle.style.cssText = 'font-size:12px;color:rgba(255,255,255,0.52);margin-bottom:16px;text-align:left;';
        subtitle.textContent = '模组列表、设置编辑与手动刷新入口';
        panel.appendChild(subtitle);

        document.body.appendChild(panel);
        return panel;
    }

    function renderSettingSection(container, definition) {
        if (!definition || !Array.isArray(definition.items) || definition.items.length === 0) {
            return;
        }

        var section = document.createElement('div');
        section.style.cssText = 'margin-top:12px;padding:12px;background:rgba(255,255,255,0.04);border-radius:8px;';

        var header = document.createElement('div');
        header.style.cssText = 'font-size:16px;margin-bottom:10px;color:#fff;';
        header.textContent = definition.sectionName || definition.sectionId || '设置';
        section.appendChild(header);

        for (var i = 0; i < definition.items.length; i++) {
            var item = definition.items[i];
            var row = document.createElement('div');
            row.style.cssText = 'margin-bottom:10px;';

            var label = document.createElement('div');
            label.style.cssText = 'font-size:14px;margin-bottom:4px;';
            label.textContent = item.label || item.key;
            row.appendChild(label);

            if (item.description) {
                var desc = document.createElement('div');
                desc.style.cssText = 'font-size:12px;color:rgba(255,255,255,0.55);margin-bottom:6px;';
                desc.textContent = item.description;
                row.appendChild(desc);
            }

            if (item.type === 'text') {
                var input = document.createElement('input');
                input.type = 'text';
                input.value = item.value || '';
                input.placeholder = item.placeholder || '';
                input.setAttribute('data-mod-id', definition.modId || '');
                input.setAttribute('data-setting-key', item.key || '');
                input.style.cssText = 'width:100%;padding:10px 12px;border-radius:6px;border:1px solid rgba(255,255,255,0.15);'
                    + 'background:rgba(255,255,255,0.08);color:#fff;outline:none;font-family:inherit;';
                row.appendChild(input);
            }

            section.appendChild(row);
        }

        container.appendChild(section);
    }

    function openSettingsPanel(mod) {
        var panel = createPanelShell();
        var definitions = window.WGWModLoader.getSettingDefinitions().filter(function(def) {
            return def && def.modId === mod.id;
        });

        var heading = document.createElement('div');
        heading.style.cssText = 'font-size:18px;color:#fff;margin-bottom:12px;text-align:left;';
        heading.textContent = '⚙ ' + mod.name + ' 设置';
        panel.appendChild(heading);

        var content = document.createElement('div');
        content.style.cssText = 'margin-bottom:16px;flex:1;overflow-y:auto;padding-right:6px;';
        if (definitions.length === 0) {
            var empty = document.createElement('div');
            empty.style.cssText = 'font-size:13px;color:rgba(255,255,255,0.5);text-align:center;padding:12px 0;';
            empty.textContent = '该模组暂未提供可配置项';
            content.appendChild(empty);
        } else {
            for (var i = 0; i < definitions.length; i++) {
                renderSettingSection(content, definitions[i]);
            }
        }
        panel.appendChild(content);

        var actionBar = document.createElement('div');
        actionBar.style.cssText = 'display:flex;gap:12px;justify-content:center;padding-top:4px;';

        var saveBtn = document.createElement('button');
        saveBtn.textContent = '[ 保存 ]';
        saveBtn.style.cssText = 'padding:8px 18px;border:none;border-radius:6px;background:rgba(255,255,255,0.12);color:#fff;font-family:inherit;cursor:pointer;';
        saveBtn.onclick = function() {
            var patch = { paths: {}, settings: {} };
            var inputs = panel.querySelectorAll('input[data-setting-key]');
            for (var j = 0; j < inputs.length; j++) {
                var current = inputs[j];
                var key = current.getAttribute('data-setting-key');
                var modId = current.getAttribute('data-mod-id');
                if (modId === 'wgw.modloader' && key === 'modsDir') {
                    patch.paths.modsDir = current.value;
                } else {
                    if (!patch.settings[modId]) patch.settings[modId] = {};
                    patch.settings[modId][key] = current.value;
                }
            }
            window.WGWModLoader.saveConfigPatch(patch);
            window.WGWModLoader.showNotification('设置已保存，模组列表已按当前配置重新扫描');
            closePanel();
        };
        actionBar.appendChild(saveBtn);

        var backBtn = document.createElement('button');
        backBtn.textContent = '[ 返回 ]';
        backBtn.style.cssText = 'padding:8px 18px;border:none;border-radius:6px;background:rgba(255,255,255,0.08);color:#fff;font-family:inherit;cursor:pointer;';
        backBtn.onclick = function() {
            showModPanel(true);
        };
        actionBar.appendChild(backBtn);

        panel.appendChild(actionBar);
    }

    function createModButton() {
        if (document.getElementById('wgw-modloader-btn')) {
            return true;
        }

        var containers = document.querySelectorAll('.flex.flex-row.gap-x-\\[60px\\]');
        if (containers.length === 0) return false;

        var targetContainer = containers[containers.length - 1];
        if (!targetContainer) return false;

        var modButton = document.createElement('button');
        modButton.id = 'wgw-modloader-btn';
        modButton.className = 'hover:text-highlight group flex cursor-none items-center text-[27px] leading-[30px] flex-col gap-y-[20px] text-white nice-breathe-glow-highlight';

        modButton.innerHTML =
            '<div class="relative">'
                + '<div class="group-hover:text-highlight text-white flex items-center justify-center" style="width: 100px; height: 100px; transform: none; font-family: \'Zpix\', \'Zpix-v3.1.6\', monospace; font-size: 82px; line-height: 1;">'
                    + '<span style="display: inline-block; transform: translateY(4px);">模</span>'
                + '</div>'
                + '<div class="absolute right-0 bottom-0"></div>'
            + '</div>'
            + '<span class="group gap-y-0 flex flex-row">'
                + '<span class="relative flex flex-col items-center justify-center text-[27px] leading-[30px] h-[30px] w-[30px]">'
                    + '<span class="relative inline-block cursor-none">模</span>'
                + '</span>'
                + '<span class="relative flex flex-col items-center justify-center text-[27px] leading-[30px] h-[30px] w-[30px]">'
                    + '<span class="relative inline-block cursor-none">组</span>'
                + '</span>'
            + '</span>';

        modButton.onclick = function() {
            showModPanel();
        };

        targetContainer.insertBefore(modButton, targetContainer.firstChild);
        console.log('[WGW ModLoader] 模组菜单按钮已创建');
        return true;
    }

    function showModPanel(forceOpen) {
        var existing = document.getElementById('wgw-modloader-panel');
        if (existing && !forceOpen) {
            closePanel();
            return;
        }

        var mods = window.WGWModLoader.getMods() || [];
        var panel = createPanelShell();

        var toolbar = document.createElement('div');
        toolbar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px;';

        var hint = document.createElement('div');
        hint.style.cssText = 'font-size:12px;color:rgba(255,255,255,0.45);text-align:left;';
        hint.textContent = '当前模组目录：' + (((window.WGWModLoader.getConfig().paths || {}).modsDir) || '未设置');
        toolbar.appendChild(hint);

        var actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;';

        var reinjectBtn = document.createElement('button');
        reinjectBtn.textContent = '[ 重新注入 ]';
        reinjectBtn.style.cssText = 'padding:7px 12px;border:none;border-radius:6px;background:rgba(248,210,74,0.18);color:#f8d24a;font-family:inherit;cursor:pointer;';
        reinjectBtn.onclick = function() {
            window.WGWModLoader.reinjectRenderer();
            window.WGWModLoader.showNotification('已请求重新注入当前界面');
        };
        actions.appendChild(reinjectBtn);

        var refreshBtn = document.createElement('button');
        refreshBtn.textContent = '[ 刷新列表 ]';
        refreshBtn.style.cssText = 'padding:7px 12px;border:none;border-radius:6px;background:rgba(255,255,255,0.12);color:#fff;font-family:inherit;cursor:pointer;';
        refreshBtn.onclick = function() {
            window.WGWModLoader.refreshMods();
            window.WGWModLoader.showNotification('已请求重新扫描模组目录');
        };
        actions.appendChild(refreshBtn);

        toolbar.appendChild(actions);
        panel.appendChild(toolbar);

        var listContainer = document.createElement('div');
        listContainer.style.cssText = 'flex:1;min-height:0;overflow:hidden;margin-bottom:12px;';

        if (mods.length === 0) {
            var empty = document.createElement('div');
            empty.style.cssText = 'height:100%;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,0.5);text-align:center;padding:16px 0;font-size:14px;background:rgba(255,255,255,0.03);border-radius:8px;';
            empty.textContent = '暂无已安装的模组';
            listContainer.appendChild(empty);
        } else {
            var list = document.createElement('div');
            list.style.cssText = 'height:100%;overflow-y:auto;padding-right:4px;';

            for (var i = 0; i < mods.length; i++) {
                var mod = mods[i];
                var item = document.createElement('div');
                item.style.cssText = 'padding:12px;margin:0 0 8px;background:rgba(255,255,255,0.05);border-radius:8px;font-size:14px;';

                var itemHeader = document.createElement('div');
                itemHeader.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:12px;';

                var itemInfo = document.createElement('div');
                itemInfo.style.cssText = 'flex:1;min-width:0;';
                itemInfo.innerHTML = '<div style="font-size:16px;line-height:1.35;word-break:break-word;">'
                    + escapeHtml(mod.name)
                    + ' <span style="color:rgba(255,255,255,0.4);font-size:12px;">v'
                    + escapeHtml(mod.version)
                    + '</span></div>'
                    + '<div style="font-size:12px;color:rgba(255,255,255,0.55);margin-top:6px;line-height:1.5;word-break:break-word;">'
                    + escapeHtml(mod.description || (mod.builtin ? 'ModLoader 内置模组' : '暂无描述'))
                    + '</div>';
                itemHeader.appendChild(itemInfo);

                var actionBtn = document.createElement('button');
                actionBtn.textContent = '[ 设置 ]';
                actionBtn.style.cssText = 'padding:6px 12px;border:none;border-radius:6px;background:rgba(255,255,255,0.12);color:#fff;font-family:inherit;cursor:pointer;flex-shrink:0;';
                actionBtn.onclick = (function(currentMod) {
                    return function() {
                        openSettingsPanel(currentMod);
                    };
                })(mod);
                itemHeader.appendChild(actionBtn);

                item.appendChild(itemHeader);
                list.appendChild(item);
            }
            listContainer.appendChild(list);
        }

        panel.appendChild(listContainer);

        var closeBtn = document.createElement('div');
        closeBtn.style.cssText = 'text-align:center;padding:12px 8px 0;cursor:pointer;color:rgba(255,255,255,0.6);font-size:14px;';
        closeBtn.textContent = '[ 关闭 ]';
        closeBtn.onclick = function() {
            closePanel();
        };
        panel.appendChild(closeBtn);
    }

    function startPersistentMonitoring() {
        buttonCheckInterval = setInterval(function() {
            if (!document.getElementById('wgw-modloader-btn')) {
                createModButton();
            }
        }, 1000);

        domObserver = new MutationObserver(function() {
            if (!document.getElementById('wgw-modloader-btn')) {
                createModButton();
            }
        });

        domObserver.observe(document.body, {
            childList: true,
            subtree: true
        });

        console.log('[WGW ModLoader] 持久化监控已启动');
    }

    function initialize() {
        var tryCreate = setInterval(function() {
            if (createModButton()) {
                clearInterval(tryCreate);
                startPersistentMonitoring();
                window.WGWModLoader._markReady();
            }
        }, 500);

        setTimeout(function() {
            clearInterval(tryCreate);
        }, 10000);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initialize);
    } else {
        initialize();
    }

    console.log('[WGW ModLoader] 渲染进程注入成功');
})();

// ========== 渲染层结束 ==========

// ==UserScript==
// @name         YouTube Personal Tools
// @namespace    local.youtube.personal.tools
// @version      1.1.1
// @description  Shorts → normal player + playback speed ±0.1x + R rotate + AV1 blocking
// @author       Personal
// @homepageURL  https://github.com/NAEGYEIN/N-Scripts/tree/main/Youtube-tweaks
// @supportURL   https://github.com/NAEGYEIN/N-Scripts/issues
// @updateURL    https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/Youtube-tweaks/youtube-tweaks.meta.js
// @downloadURL  https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/Youtube-tweaks/youtube-tweaks.user.js
// @match        https://www.youtube.com/*
// @run-at       document-start
// @grant        none
// @sandbox      raw
// ==/UserScript==

(() => {
    'use strict';

    const VERSION = '1.1.1';

    const CONFIG = {
        redirectShorts: true,
        playbackSpeedStep: 0.1,
        playbackSpeedMin: 0.25,
        playbackSpeedMax: 2.0,
        rotateKey: 'KeyR',
        blockAV1: true,
        debug: false,
    };

    const log = (...args) => {
        if (CONFIG.debug) {
            console.log('[YT Personal Tools]', ...args);
        }
    };

    function getPlayer() {
        return document.querySelector('#movie_player');
    }

    function getVideo(player = getPlayer()) {
        return player?.querySelector('video.html5-main-video, video') || null;
    }

    function isTextInput(element) {
        if (!(element instanceof Element)) return false;

        return Boolean(
            element.closest(
                'input, textarea, select, [contenteditable="true"], [role="textbox"]'
            )
        );
    }

    function consumeShortcut(event) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
    }

    function showToast(id, text) {
        document.getElementById(id)?.remove();

        const toast = document.createElement('div');

        toast.id = id;
        toast.textContent = text;

        Object.assign(toast.style, {
            position: 'fixed',
            left: '50%',
            top: '15%',
            transform: 'translateX(-50%)',
            zIndex: '2147483647',
            padding: '8px 14px',
            borderRadius: '6px',
            background: 'rgba(0,0,0,.78)',
            color: '#fff',
            font: '500 16px system-ui, sans-serif',
            pointerEvents: 'none',
        });

        document.body?.appendChild(toast);

        setTimeout(() => toast.remove(), 700);
    }


    /* =========================================================
       1. SHORTS → NORMAL WATCH PLAYER
       ========================================================= */

    function shortsIdFromPath(pathname = location.pathname) {
        const match = pathname.match(/^\/shorts\/([^/?#]+)/);

        if (!match) return null;

        try {
            return decodeURIComponent(match[1]);
        } catch {
            return match[1];
        }
    }

    function makeWatchUrl(videoId, source = location.href) {
        const src = new URL(source, location.origin);
        const target = new URL('/watch', src.origin);

        target.searchParams.set('v', videoId);

        for (const [key, value] of src.searchParams) {
            if (key !== 'v') {
                target.searchParams.append(key, value);
            }
        }

        target.hash = src.hash;

        return target.href;
    }

    if (CONFIG.redirectShorts) {
        const initialShortId = shortsIdFromPath();

        if (initialShortId) {
            location.replace(makeWatchUrl(initialShortId));
            return;
        }
    }

    function rewriteShortAnchor(event) {
        if (!CONFIG.redirectShorts) return;

        const target =
            event.target instanceof Element
                ? event.target
                : event.target?.parentElement;

        const anchor = target?.closest?.('a[href*="/shorts/"]');

        if (!anchor) return;

        try {
            const url = new URL(anchor.href, location.origin);
            const videoId = shortsIdFromPath(url.pathname);

            if (!videoId) return;

            anchor.href = makeWatchUrl(videoId, url.href);

            log('Shorts link rewritten:', anchor.href);
        } catch (error) {
            log('Failed to rewrite Shorts link:', error);
        }
    }

    for (const eventName of ['pointerdown', 'auxclick', 'click']) {
        document.addEventListener(eventName, rewriteShortAnchor, true);
    }

    function reelVideoId(detail) {
        return (
            detail?.endpoint?.reelWatchEndpoint?.videoId ||
            detail?.pageData?.endpoint?.reelWatchEndpoint?.videoId ||
            null
        );
    }

    let lastShortRedirect = {
        id: null,
        time: 0,
    };

    function navigateToWatch(videoId) {
        const now = performance.now();

        if (
            lastShortRedirect.id === videoId &&
            now - lastShortRedirect.time < 750
        ) {
            return;
        }

        lastShortRedirect = {
            id: videoId,
            time: now,
        };

        const endpoint = {
            commandMetadata: {
                webCommandMetadata: {
                    url: '/watch?v=' + encodeURIComponent(videoId),
                    webPageType: 'WEB_PAGE_TYPE_WATCH',
                    rootVe: 3832,
                },
            },
            watchEndpoint: {
                videoId,
            },
        };

        queueMicrotask(() => {
            const target = document.querySelector('ytd-app') || document;

            target.dispatchEvent(
                new CustomEvent('yt-navigate', {
                    bubbles: true,
                    composed: true,
                    detail: { endpoint },
                })
            );
        });

        log('Shorts → Watch:', videoId);
    }

    document.addEventListener(
        'yt-navigate',
        event => {
            if (!CONFIG.redirectShorts) return;

            const videoId = reelVideoId(event.detail);

            if (!videoId) return;

            event.stopPropagation();
            event.stopImmediatePropagation();

            if (event.cancelable) {
                event.preventDefault();
            }

            navigateToWatch(videoId);
        },
        true
    );


    /* =========================================================
       2. PLAYBACK SPEED — Shift + < / >
       ========================================================= */

    document.addEventListener(
        'keydown',
        event => {
            if (
                !event.shiftKey ||
                event.ctrlKey ||
                event.altKey ||
                event.metaKey ||
                isTextInput(event.target)
            ) {
                return;
            }

            let direction = 0;

            if (event.code === 'Comma') {
                direction = -1;
            } else if (event.code === 'Period') {
                direction = 1;
            }

            if (!direction) return;

            const video = getVideo();

            if (!video) return;

            consumeShortcut(event);

            const nextRate = Math.min(
                CONFIG.playbackSpeedMax,
                Math.max(
                    CONFIG.playbackSpeedMin,
                    Math.round(
                        (
                            video.playbackRate +
                            direction * CONFIG.playbackSpeedStep
                        ) * 10
                    ) / 10
                )
            );

            video.playbackRate = nextRate;

            showToast('ytpt-speed-toast', nextRate.toFixed(1) + '×');

            log('Playback rate:', nextRate);
        },
        true
    );


    /* =========================================================
       3. VIDEO ROTATE — R (PLAYER FOCUS ONLY)
       ========================================================= */

    const ROTATION_ROOT_CLASS = 'ytpt-video-rotated';
    const ROTATION_FULLSCREEN_CLASS =
        'ytpt-video-rotated-fullscreen';
    const ROTATION_STYLE_ID = 'ytpt-rotate-style';

    const PLAYER_WIDTH_PROPERTY =
        '--ytpt-portrait-player-width';
    const PLAYER_HEIGHT_PROPERTY =
        '--ytpt-portrait-player-height';
    const VIDEO_WIDTH_PROPERTY =
        '--ytpt-rotated-video-width';
    const VIDEO_HEIGHT_PROPERTY =
        '--ytpt-rotated-video-height';

    const sourceAspectCache = new WeakMap();

    let rotated = false;
    let observedLayoutFrame = null;
    let observedPlayer = null;
    let rotationFrame = 0;

    const rotationResizeObserver =
        typeof ResizeObserver === 'function'
            ? new ResizeObserver(() => {
                scheduleRotationLayout();
            })
            : null;

    function isPlayerFocused(player = getPlayer()) {
        if (!player) return false;

        const active = document.activeElement;

        return Boolean(
            active &&
            (active === player || player.contains(active))
        );
    }

    function ensureRotationStyle() {
        if (document.getElementById(ROTATION_STYLE_ID)) {
            return true;
        }

        const parent = document.head || document.documentElement;

        if (!parent) return false;

        const style = document.createElement('style');

        style.id = ROTATION_STYLE_ID;
        style.textContent = `
html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #player {
    width: var(${PLAYER_WIDTH_PROPERTY}) !important;
    height: var(${PLAYER_HEIGHT_PROPERTY}) !important;
    min-width: 0 !important;
    min-height: 0 !important;
    max-width: var(${PLAYER_WIDTH_PROPERTY}) !important;
    max-height: var(${PLAYER_HEIGHT_PROPERTY}) !important;
    aspect-ratio: auto !important;
    margin-left: auto !important;
    margin-right: auto !important;
}

html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #player-container,
html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #player-container-outer,
html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #player-container-inner,
html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy ytd-player,
html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #ytd-player,
html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #movie_player {
    width: 100% !important;
    height: 100% !important;
    min-width: 0 !important;
    min-height: 0 !important;
    max-width: none !important;
    max-height: none !important;
    aspect-ratio: auto !important;
}

html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #player-theater-container,
html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #player-full-bleed-container,
html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #full-bleed-container {
    height: var(${PLAYER_HEIGHT_PROPERTY}) !important;
    min-height: var(${PLAYER_HEIGHT_PROPERTY}) !important;
    max-height: var(${PLAYER_HEIGHT_PROPERTY}) !important;
}

html.${ROTATION_ROOT_CLASS}:not(.${ROTATION_FULLSCREEN_CLASS})
    ytd-watch-flexy #player-container-outer {
    width: var(${PLAYER_WIDTH_PROPERTY}) !important;
    height: var(${PLAYER_HEIGHT_PROPERTY}) !important;
    margin-left: auto !important;
    margin-right: auto !important;
    padding: 0 !important;
}

html.${ROTATION_ROOT_CLASS}
    #movie_player .html5-video-container {
    width: 100% !important;
    height: 100% !important;
}

html.${ROTATION_ROOT_CLASS}
    #movie_player .html5-video-container > video.html5-main-video {
    width: var(${VIDEO_WIDTH_PROPERTY}) !important;
    height: var(${VIDEO_HEIGHT_PROPERTY}) !important;
    max-width: none !important;
    max-height: none !important;
    left: calc(
        50% - var(${VIDEO_WIDTH_PROPERTY}) / 2
    ) !important;
    top: calc(
        50% - var(${VIDEO_HEIGHT_PROPERTY}) / 2
    ) !important;
    transform: rotate(90deg) !important;
    transform-origin: 50% 50% !important;
}
`;

        parent.appendChild(style);

        return true;
    }

    function getLayoutFrame(player = getPlayer()) {
        return (
            document.querySelector(
                'ytd-watch-flexy #player-container-outer'
            ) ||
            player
        );
    }

    function readSourceAspect(video) {
        if (!video) return 16 / 9;

        const cached = sourceAspectCache.get(video);

        if (cached) return cached;

        let width = video.videoWidth;
        let height = video.videoHeight;

        if (!(width > 0 && height > 0)) {
            width = video.offsetWidth;
            height = video.offsetHeight;
        }

        const aspect =
            width > 0 && height > 0
                ? width / height
                : 16 / 9;

        sourceAspectCache.set(video, aspect);

        return aspect;
    }

    function fitAspect(maxWidth, maxHeight, aspect) {
        if (
            !(maxWidth > 0) ||
            !(maxHeight > 0) ||
            !(aspect > 0)
        ) {
            return {
                width: 0,
                height: 0,
            };
        }

        let width = maxWidth;
        let height = width / aspect;

        if (height > maxHeight) {
            height = maxHeight;
            width = height * aspect;
        }

        return {
            width,
            height,
        };
    }

    function setRotationVariables(
        root,
        playerWidth,
        playerHeight,
        rotatedWidth,
        rotatedHeight
    ) {
        root.style.setProperty(
            PLAYER_WIDTH_PROPERTY,
            playerWidth + 'px'
        );
        root.style.setProperty(
            PLAYER_HEIGHT_PROPERTY,
            playerHeight + 'px'
        );

        /*
         * video 요소 자체는 회전 전 크기여야 하므로
         * 최종 표시 폭/높이를 서로 바꿔 넣는다.
         */
        root.style.setProperty(
            VIDEO_WIDTH_PROPERTY,
            rotatedHeight + 'px'
        );
        root.style.setProperty(
            VIDEO_HEIGHT_PROPERTY,
            rotatedWidth + 'px'
        );
    }

    function clearRotationVariables(root) {
        root.style.removeProperty(PLAYER_WIDTH_PROPERTY);
        root.style.removeProperty(PLAYER_HEIGHT_PROPERTY);
        root.style.removeProperty(VIDEO_WIDTH_PROPERTY);
        root.style.removeProperty(VIDEO_HEIGHT_PROPERTY);
    }

    function observeRotationTargets(layoutFrame, player) {
        if (!rotationResizeObserver) return;

        if (observedLayoutFrame !== layoutFrame) {
            if (observedLayoutFrame) {
                rotationResizeObserver.unobserve(
                    observedLayoutFrame
                );
            }

            observedLayoutFrame = layoutFrame;

            if (observedLayoutFrame) {
                rotationResizeObserver.observe(
                    observedLayoutFrame
                );
            }
        }

        if (observedPlayer !== player) {
            if (observedPlayer) {
                rotationResizeObserver.unobserve(
                    observedPlayer
                );
            }

            observedPlayer = player;

            if (observedPlayer) {
                rotationResizeObserver.observe(
                    observedPlayer
                );
            }
        }
    }

    function stopObservingRotationTargets() {
        if (!rotationResizeObserver) return;

        if (observedLayoutFrame) {
            rotationResizeObserver.unobserve(
                observedLayoutFrame
            );
        }

        if (observedPlayer) {
            rotationResizeObserver.unobserve(
                observedPlayer
            );
        }

        observedLayoutFrame = null;
        observedPlayer = null;
    }

    function isFullscreenPlayer(player) {
        return Boolean(
            document.fullscreenElement ||
            player?.closest?.('ytd-watch-flexy[fullscreen]')
        );
    }

    function availablePortraitFrame(layoutFrame) {
        const frameRect = layoutFrame.getBoundingClientRect();
        const hostRect =
            layoutFrame.parentElement?.getBoundingClientRect();

        const maxWidth =
            hostRect?.width > 0
                ? hostRect.width
                : frameRect.width > 0
                    ? frameRect.width
                    : window.innerWidth;

        const top = Math.max(0, frameRect.top);

        const maxHeight = Math.max(
            160,
            window.innerHeight - top - 8
        );

        return {
            width: maxWidth,
            height: maxHeight,
        };
    }

    function updateRotationLayout() {
        if (!rotated) return false;

        const root = document.documentElement;
        const player = getPlayer();
        const video = getVideo(player);
        const layoutFrame = getLayoutFrame(player);

        if (!root || !player || !video || !layoutFrame) {
            return false;
        }

        observeRotationTargets(layoutFrame, player);

        const sourceAspect = readSourceAspect(video);
        const rotatedAspect = 1 / sourceAspect;
        const fullscreen = isFullscreenPlayer(player);

        root.classList.toggle(
            ROTATION_FULLSCREEN_CLASS,
            fullscreen
        );

        if (fullscreen) {
            const playerRect = player.getBoundingClientRect();
            const fitted = fitAspect(
                playerRect.width,
                playerRect.height,
                rotatedAspect
            );

            setRotationVariables(
                root,
                playerRect.width,
                playerRect.height,
                fitted.width,
                fitted.height
            );

            return fitted.width > 0 && fitted.height > 0;
        }

        const available = availablePortraitFrame(layoutFrame);
        const fitted = fitAspect(
            available.width,
            available.height,
            rotatedAspect
        );

        setRotationVariables(
            root,
            fitted.width,
            fitted.height,
            fitted.width,
            fitted.height
        );

        return fitted.width > 0 && fitted.height > 0;
    }

    function scheduleRotationLayout() {
        if (!rotated || rotationFrame) return;

        rotationFrame = requestAnimationFrame(() => {
            rotationFrame = 0;
            updateRotationLayout();
        });
    }

    function setRotated(nextRotated) {
        const root = document.documentElement;
        const video = getVideo();

        if (!root) return false;

        rotated = Boolean(nextRotated);

        if (!rotated) {
            root.classList.remove(
                ROTATION_ROOT_CLASS,
                ROTATION_FULLSCREEN_CLASS
            );
            clearRotationVariables(root);
            stopObservingRotationTargets();

            if (rotationFrame) {
                cancelAnimationFrame(rotationFrame);
                rotationFrame = 0;
            }

            return true;
        }

        if (!video || !ensureRotationStyle()) {
            rotated = false;
            return false;
        }

        /*
         * YouTube가 영상 요소 크기를 바꾸기 전에
         * 원본 가로/세로 비율을 먼저 기억한다.
         */
        readSourceAspect(video);

        root.classList.add(ROTATION_ROOT_CLASS);

        if (!updateRotationLayout()) {
            root.classList.remove(
                ROTATION_ROOT_CLASS,
                ROTATION_FULLSCREEN_CLASS
            );
            clearRotationVariables(root);
            rotated = false;
            return false;
        }

        return true;
    }

    function toggleRotation() {
        return setRotated(!rotated);
    }

    document.addEventListener(
        'keydown',
        event => {
            if (
                event.code !== CONFIG.rotateKey ||
                event.repeat ||
                event.shiftKey ||
                event.ctrlKey ||
                event.altKey ||
                event.metaKey ||
                isTextInput(event.target)
            ) {
                return;
            }

            const player = getPlayer();

            if (!isPlayerFocused(player)) return;

            if (!toggleRotation()) return;

            consumeShortcut(event);

            log(
                'Video rotation:',
                rotated ? '90deg' : '0deg'
            );
        },
        true
    );

    document.addEventListener(
        'yt-navigate-finish',
        () => setRotated(false),
        true
    );

    document.addEventListener(
        'fullscreenchange',
        scheduleRotationLayout,
        true
    );

    window.addEventListener(
        'resize',
        scheduleRotationLayout,
        false
    );


    /* =========================================================
       4. AV1 BLOCK
       ========================================================= */

    function isAV1VideoType(type) {
        return (
            typeof type === 'string' &&
            /^video\//i.test(type) &&
            /\b(?:av01|av1)\b/i.test(type)
        );
    }

    function installAV1Block() {
        if (!CONFIG.blockAV1) return;

        const MediaSourceClass =
            window.MediaSource ||
            window.WebKitMediaSource;

        if (
            MediaSourceClass &&
            typeof MediaSourceClass.isTypeSupported === 'function'
        ) {
            const originalIsTypeSupported =
                MediaSourceClass.isTypeSupported.bind(MediaSourceClass);

            MediaSourceClass.isTypeSupported = function (type) {
                if (isAV1VideoType(type)) {
                    log('Blocked AV1 MediaSource:', type);
                    return false;
                }

                return originalIsTypeSupported(type);
            };
        }

        const mediaPrototype = window.HTMLMediaElement?.prototype;

        if (
            mediaPrototype &&
            typeof mediaPrototype.canPlayType === 'function'
        ) {
            const originalCanPlayType = mediaPrototype.canPlayType;

            mediaPrototype.canPlayType = function (type) {
                if (isAV1VideoType(type)) {
                    log('Blocked AV1 canPlayType:', type);
                    return '';
                }

                return originalCanPlayType.call(this, type);
            };
        }

        const mediaCapabilities = navigator.mediaCapabilities;

        if (
            mediaCapabilities &&
            typeof mediaCapabilities.decodingInfo === 'function'
        ) {
            const originalDecodingInfo =
                mediaCapabilities.decodingInfo.bind(mediaCapabilities);

            mediaCapabilities.decodingInfo = async function (config) {
                const contentType = config?.video?.contentType;

                if (isAV1VideoType(contentType)) {
                    log('Blocked AV1 MediaCapabilities:', contentType);

                    return {
                        supported: false,
                        smooth: false,
                        powerEfficient: false,
                        keySystemAccess: null,
                    };
                }

                return originalDecodingInfo(config);
            };
        }

        log('AV1 blocking enabled');
    }

    installAV1Block();


    /* =========================================================
       DEBUG
       ========================================================= */

    window.__YTPT = {
        version: VERSION,
        config: CONFIG,
        get rotated() {
            return rotated;
        },
        toggleRotation,
        resetRotation() {
            return setRotated(false);
        },
        testAV1() {
            return {
                MediaSource:
                    window.MediaSource?.isTypeSupported?.(
                        'video/mp4; codecs="av01.0.05M.08"'
                    ),
                canPlayType:
                    document
                        .createElement('video')
                        .canPlayType(
                            'video/mp4; codecs="av01.0.05M.08"'
                        ),
            };
        },
    };

    log('YouTube Personal Tools v' + VERSION + ' loaded');
})();

// ==UserScript==
// @name         YouTube Tweaks
// @namespace    local.youtube.personal.tools
// @version      1.2.4
// @description  Shorts → normal player + playback speed ±0.1x + R rotate + AV1 blocking
// @author       Personal
// @homepageURL  https://github.com/NAEGYEIN/N-Scripts/tree/main/Youtube-tweaks
// @supportURL   https://github.com/NAEGYEIN/N-Scripts/issues
// @updateURL    https://github.com/NAEGYEIN/N-Scripts/raw/refs/heads/main/Youtube-tweaks/youtube-tweaks.meta.js
// @downloadURL  https://github.com/NAEGYEIN/N-Scripts/raw/refs/heads/main/Youtube-tweaks/youtube-tweaks.user.js
// @match        https://www.youtube.com/*
// @run-at       document-start
// @grant        none
// @sandbox      raw
// ==/UserScript==

(() => {
    'use strict';

    const VERSION = '1.2.4';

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
            console.log('[YouTube Tweaks]', ...args);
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
       3. VIDEO ROTATE — R / ROTATE MODE
       ========================================================= */

    const ROTATION_ROOT_CLASS = 'ytpt-video-rotated';
    const ROTATION_FULLSCREEN_CLASS =
        'ytpt-video-rotated-fullscreen';
    const ROTATION_STYLE_ID = 'ytpt-rotate-style';
    const ROTATE_TOGGLE_ID = 'ytpt-rotate-toggle';
    const ROTATE_TOGGLE_ON_CLASS = 'ytpt-rotate-on';

    const PLAYER_WIDTH_PROPERTY =
        '--ytpt-portrait-player-width';
    const PLAYER_HEIGHT_PROPERTY =
        '--ytpt-portrait-player-height';
    const VIDEO_WIDTH_PROPERTY =
        '--ytpt-rotated-video-width';
    const VIDEO_HEIGHT_PROPERTY =
        '--ytpt-rotated-video-height';
    const VIDEO_LEFT_PROPERTY =
        '--ytpt-rotated-video-left';
    const VIDEO_TOP_PROPERTY =
        '--ytpt-rotated-video-top';
    const ROTATION_SESSION_KEY =
        'ytpt.rotate-mode';
    const ROTATION_SETTLE_DELAYS = [
        0,
        120,
        400,
        1000,
    ];

    function readStoredRotation() {
        try {
            return (
                sessionStorage.getItem(
                    ROTATION_SESSION_KEY
                ) === '1'
            );
        } catch {
            return false;
        }
    }

    function storeRotatedState(value) {
        try {
            if (value) {
                sessionStorage.setItem(
                    ROTATION_SESSION_KEY,
                    '1'
                );
            } else {
                sessionStorage.removeItem(
                    ROTATION_SESSION_KEY
                );
            }
        } catch {
            // Same-tab persistence is best-effort only.
        }
    }

    let rotated = readStoredRotation();
    let rotationFrame = 0;
    let rotationVerificationFrame = 0;
    let rotationSettleToken = 0;
    let rotationRestoreToken = 0;
    let rotateToggleInstallToken = 0;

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
        style.textContent = [
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #player {',
            'width: var(' + PLAYER_WIDTH_PROPERTY + ') !important;',
            'height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            'min-width: 0 !important;',
            'min-height: 0 !important;',
            'max-width: var(' + PLAYER_WIDTH_PROPERTY + ') !important;',
            'max-height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            'aspect-ratio: auto !important;',
            'margin-left: 0 !important;',
            'margin-right: 0 !important;',
            '}',

            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #player-container,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #player-container-outer,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #player-container-inner,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy ytd-player,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #ytd-player,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #movie_player {',
            'width: 100% !important;',
            'height: 100% !important;',
            'min-width: 0 !important;',
            'min-height: 0 !important;',
            'max-width: none !important;',
            'max-height: none !important;',
            'aspect-ratio: auto !important;',
            '}',

            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #player-theater-container,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #player-full-bleed-container,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #full-bleed-container {',
            'height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            'min-height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            'max-height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            '}',

            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy #player-container-outer {',
            'width: 100% !important;',
            'height: 100% !important;',
            'margin-left: auto !important;',
            'margin-right: auto !important;',
            'padding: 0 !important;',
            '}',

            'html.' + ROTATION_ROOT_CLASS +
                ' #movie_player .html5-video-container {',
            'width: 100% !important;',
            'height: 100% !important;',
            '}',

            'html.' + ROTATION_ROOT_CLASS +
                ' #movie_player .html5-video-container > video.html5-main-video {',
            'width: var(' + VIDEO_WIDTH_PROPERTY + ') !important;',
            'height: var(' + VIDEO_HEIGHT_PROPERTY + ') !important;',
            'max-width: none !important;',
            'max-height: none !important;',
            'left: var(' + VIDEO_LEFT_PROPERTY + ') !important;',
            'top: var(' + VIDEO_TOP_PROPERTY + ') !important;',
            'transform: rotate(90deg) !important;',
            'transform-origin: 50% 50% !important;',
            '}',

            '#' + ROTATE_TOGGLE_ID + ' {',
            'display: inline-flex;',
            'align-items: center;',
            'gap: 8px;',
            'box-sizing: border-box;',
            'margin-right: 8px;',
            'border: 1px solid transparent;',
            'background: rgba(255,255,255,.14);',
            'color: var(--yt-spec-text-primary, #f1f1f1);',
            'font-family: Roboto, Arial, sans-serif;',
            'font-weight: 700;',
            'cursor: pointer;',
            'white-space: nowrap;',
            'flex: none;',
            '}',

            '#' + ROTATE_TOGGLE_ID + ':hover {',
            'background: rgba(255,255,255,.16);',
            '}',

            '#' + ROTATE_TOGGLE_ID + ' .ytpt-rotate-light {',
            'width: 11px;',
            'height: 11px;',
            'border-radius: 50%;',
            'background: #8a8a8a;',
            'box-shadow: 0 0 0 2px rgba(138,138,138,.24);',
            '}',

            '#' + ROTATE_TOGGLE_ID + '.' +
                ROTATE_TOGGLE_ON_CLASS + ' {',
            'background: rgba(128,135,71,.78);',
            'border-color: rgba(210,220,104,.72);',
            'color: #fbffd8;',
            '}',

            '#' + ROTATE_TOGGLE_ID + '.' +
                ROTATE_TOGGLE_ON_CLASS +
                ' .ytpt-rotate-light {',
            'background: #d2dc5d;',
            'box-shadow: 0 0 0 2px rgba(210,220,93,.35),' +
                ' 0 0 10px rgba(210,220,93,.9);',
            '}',

            '#' + ROTATE_TOGGLE_ID + ' .ytpt-rotate-state {',
            'font-weight: 700;',
            'opacity: .88;',
            '}',

            '#' + ROTATE_TOGGLE_ID + '.' +
                ROTATE_TOGGLE_ON_CLASS +
                ' .ytpt-rotate-state {',
            'color: #f0f5a9;',
            'opacity: 1;',
            '}',
        ].join('\n');

        parent.appendChild(style);

        return true;
    }

    function getWatchFlexy(player = getPlayer()) {
        return (
            player?.closest?.('ytd-watch-flexy') ||
            document.querySelector('ytd-watch-flexy')
        );
    }

    function getLayoutFrame(player = getPlayer()) {
        return (
            document.querySelector(
                'ytd-watch-flexy #player-container-outer'
            ) ||
            player
        );
    }

    function getHorizontalHost(player, layoutFrame) {
        const flexy = getWatchFlexy(player);

        if (flexy?.hasAttribute('theater')) {
            return (
                flexy.querySelector('#full-bleed-container') ||
                flexy.querySelector('#player-theater-container') ||
                layoutFrame?.parentElement ||
                layoutFrame
            );
        }

        return (
            flexy?.querySelector('#primary-inner') ||
            flexy?.querySelector('#primary') ||
            layoutFrame?.parentElement ||
            layoutFrame
        );
    }

    function horizontalContentBounds(element) {
        if (!element) return null;

        const rect = element.getBoundingClientRect();

        if (!(rect.width > 0)) return null;

        const style = getComputedStyle(element);
        const left =
            rect.left +
            (parseFloat(style.paddingLeft) || 0) +
            (parseFloat(style.borderLeftWidth) || 0);
        const right =
            rect.right -
            (parseFloat(style.paddingRight) || 0) -
            (parseFloat(style.borderRightWidth) || 0);

        if (!(right > left)) return null;

        return {
            left,
            right,
            width: right - left,
        };
    }

    function viewportBounds() {
        const viewport = window.visualViewport;

        if (viewport) {
            return {
                left: viewport.offsetLeft,
                right: viewport.offsetLeft + viewport.width,
                top: viewport.offsetTop,
                bottom: viewport.offsetTop + viewport.height,
                width: viewport.width,
                height: viewport.height,
            };
        }

        return {
            left: 0,
            right: window.innerWidth,
            top: 0,
            bottom: window.innerHeight,
            width: window.innerWidth,
            height: window.innerHeight,
        };
    }

    function readSourceAspect(video) {
        if (!video) return null;

        if (
            video.videoWidth > 0 &&
            video.videoHeight > 0
        ) {
            return video.videoWidth / video.videoHeight;
        }

        return null;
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

        /*
         * 임의 여백값을 빼지 않는다.
         * 실제 가용 영역 안에서 넘치지 않도록
         * 최종 CSS 픽셀만 내림 처리한다.
         */
        const scale = Math.min(
            maxWidth / aspect,
            maxHeight
        );

        const height = Math.floor(scale);
        const width = Math.floor(height * aspect);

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
        const videoWidth = rotatedHeight;
        const videoHeight = rotatedWidth;

        /*
         * 회전 후 보이는 영상의 아래쪽을 플레이어 아래쪽에 맞춘다.
         * YouTube 컨트롤도 플레이어 아래쪽에 있으므로
         * 재생바/버튼이 현재 화면 하단 기준이 된다.
         */
        const centerX = playerWidth / 2;
        const centerY =
            playerHeight - rotatedHeight / 2;

        const videoLeft =
            centerX - videoWidth / 2;
        const videoTop =
            centerY - videoHeight / 2;

        root.style.setProperty(
            PLAYER_WIDTH_PROPERTY,
            playerWidth + 'px'
        );
        root.style.setProperty(
            PLAYER_HEIGHT_PROPERTY,
            playerHeight + 'px'
        );
        root.style.setProperty(
            VIDEO_WIDTH_PROPERTY,
            videoWidth + 'px'
        );
        root.style.setProperty(
            VIDEO_HEIGHT_PROPERTY,
            videoHeight + 'px'
        );
        root.style.setProperty(
            VIDEO_LEFT_PROPERTY,
            videoLeft + 'px'
        );
        root.style.setProperty(
            VIDEO_TOP_PROPERTY,
            videoTop + 'px'
        );
    }

    function clearRotationVariables(root) {
        root.style.removeProperty(PLAYER_WIDTH_PROPERTY);
        root.style.removeProperty(PLAYER_HEIGHT_PROPERTY);
        root.style.removeProperty(VIDEO_WIDTH_PROPERTY);
        root.style.removeProperty(VIDEO_HEIGHT_PROPERTY);
        root.style.removeProperty(VIDEO_LEFT_PROPERTY);
        root.style.removeProperty(VIDEO_TOP_PROPERTY);
    }

    function isFullscreenPlayer(player) {
        return Boolean(
            document.fullscreenElement ||
            player?.closest?.('ytd-watch-flexy[fullscreen]')
        );
    }

    function withNativePlayerLayout(callback) {
        const root = document.documentElement;

        if (
            !root ||
            !root.classList.contains(
                ROTATION_ROOT_CLASS
            )
        ) {
            return callback();
        }

        const hadFullscreenClass =
            root.classList.contains(
                ROTATION_FULLSCREEN_CLASS
            );

        /*
         * 현재 회전 CSS로 이미 바뀐 플레이어 크기를 다시 측정하면
         * 영상 전환마다 그 값이 다음 계산의 입력이 되어 누적 오차가
         * 생길 수 있다. 같은 프레임 안에서 회전 CSS만 잠시 빼고
         * YouTube 본래 레이아웃을 기준으로 가용 영역을 측정한다.
         */
        root.classList.remove(
            ROTATION_ROOT_CLASS,
            ROTATION_FULLSCREEN_CLASS
        );

        try {
            return callback();
        } finally {
            root.classList.add(
                ROTATION_ROOT_CLASS
            );

            if (hadFullscreenClass) {
                root.classList.add(
                    ROTATION_FULLSCREEN_CLASS
                );
            }
        }
    }

    function availablePortraitFrame(player, layoutFrame) {
        return withNativePlayerLayout(() => {
            const viewport = viewportBounds();
            const anchor =
                getWatchFlexy(player)?.querySelector('#player') ||
                layoutFrame ||
                player;

            const anchorRect =
                anchor.getBoundingClientRect();
            const widthHost =
                getHorizontalHost(player, layoutFrame);
            const hostBounds =
                horizontalContentBounds(widthHost);

            const candidateLeft =
                hostBounds?.left ?? anchorRect.left;
            const candidateRight =
                hostBounds?.right ?? anchorRect.right;

            const safeLeft = Math.max(
                viewport.left,
                candidateLeft
            );
            const safeRight = Math.min(
                viewport.right,
                candidateRight
            );

            const maxWidth = Math.floor(
                Math.max(0, safeRight - safeLeft)
            );

            /*
             * 플레이어 상단부터 현재 viewport 하단까지의 실제 높이를
             * 사용한다. 임의 여백값은 사용하지 않는다.
             */
            const maxHeight = Math.floor(
                Math.max(
                    0,
                    viewport.bottom - anchorRect.top
                )
            );

            return {
                width: maxWidth,
                height: maxHeight,
                left: safeLeft,
                right: safeRight,
                bottom: viewport.bottom,
            };
        });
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

        const sourceAspect = readSourceAspect(video);

        if (!(sourceAspect > 0)) {
            return false;
        }

        const rotatedAspect = 1 / sourceAspect;
        const fullscreen = isFullscreenPlayer(player);

        root.classList.toggle(
            ROTATION_FULLSCREEN_CLASS,
            fullscreen
        );

        if (fullscreen) {
            const playerRect = player.getBoundingClientRect();
            const playerWidth = Math.floor(playerRect.width);
            const playerHeight = Math.floor(playerRect.height);
            const fitted = fitAspect(
                playerWidth,
                playerHeight,
                rotatedAspect
            );

            setRotationVariables(
                root,
                playerWidth,
                playerHeight,
                fitted.width,
                fitted.height
            );

            return fitted.width > 0 && fitted.height > 0;
        }

        const available =
            availablePortraitFrame(player, layoutFrame);
        const fitted = fitAspect(
            available.width,
            available.height,
            rotatedAspect
        );

        setRotationVariables(
            root,
            available.width,
            available.height,
            fitted.width,
            fitted.height
        );

        return fitted.width > 0 && fitted.height > 0;
    }

    function cancelRotationVerification() {
        if (!rotationVerificationFrame) return;

        cancelAnimationFrame(rotationVerificationFrame);
        rotationVerificationFrame = 0;
    }

    function verifyRotationLayoutOnce() {
        if (!rotated) return false;

        const root = document.documentElement;
        const player = getPlayer();
        const video = getVideo(player);
        const layoutFrame = getLayoutFrame(player);

        if (!root || !player || !video || !layoutFrame) {
            return false;
        }

        const sourceAspect = readSourceAspect(video);

        if (!(sourceAspect > 0)) {
            return false;
        }

        const rotatedAspect = 1 / sourceAspect;
        const playerRect = player.getBoundingClientRect();

        if (isFullscreenPlayer(player)) {
            const playerWidth = Math.floor(playerRect.width);
            const playerHeight = Math.floor(playerRect.height);
            const fitted = fitAspect(
                playerWidth,
                playerHeight,
                rotatedAspect
            );

            setRotationVariables(
                root,
                playerWidth,
                playerHeight,
                fitted.width,
                fitted.height
            );

            return fitted.width > 0 && fitted.height > 0;
        }

        const available =
            availablePortraitFrame(player, layoutFrame);
        const currentWidth = parseFloat(
            root.style.getPropertyValue(
                PLAYER_WIDTH_PROPERTY
            )
        );
        const currentHeight = parseFloat(
            root.style.getPropertyValue(
                PLAYER_HEIGHT_PROPERTY
            )
        );

        if (
            !(currentWidth > 0) ||
            !(currentHeight > 0)
        ) {
            return false;
        }

        const overflowRight =
            playerRect.right - available.right;
        const bottomDelta =
            available.bottom - playerRect.bottom;

        let nextWidth = currentWidth;
        let nextHeight = currentHeight;
        let needsCorrection = false;

        if (overflowRight > 0.5) {
            nextWidth = Math.max(
                0,
                currentWidth - overflowRight
            );
            needsCorrection = true;
        }

        if (Math.abs(bottomDelta) >= 0.5) {
            nextHeight = Math.max(
                0,
                currentHeight + bottomDelta
            );
            needsCorrection = true;
        }

        if (!needsCorrection) {
            return true;
        }

        nextWidth = Math.floor(nextWidth);
        nextHeight = Math.floor(nextHeight);

        const fitted = fitAspect(
            nextWidth,
            nextHeight,
            rotatedAspect
        );

        setRotationVariables(
            root,
            nextWidth,
            nextHeight,
            fitted.width,
            fitted.height
        );

        return fitted.width > 0 && fitted.height > 0;
    }

    function scheduleRotationVerification() {
        if (!rotated || rotationVerificationFrame) {
            return;
        }

        rotationVerificationFrame =
            requestAnimationFrame(() => {
                rotationVerificationFrame = 0;
                verifyRotationLayoutOnce();
            });
    }

    function scheduleRotationLayout() {
        if (!rotated) return;

        cancelRotationVerification();

        if (rotationFrame) return;

        rotationFrame = requestAnimationFrame(() => {
            rotationFrame = 0;

            if (updateRotationLayout()) {
                scheduleRotationVerification();
            }
        });
    }

    function cancelRotationSettle() {
        rotationSettleToken += 1;
    }

    function scheduleRotationSettle() {
        if (!rotated) return;

        const token = ++rotationSettleToken;

        for (const delay of ROTATION_SETTLE_DELAYS) {
            setTimeout(() => {
                if (
                    token !== rotationSettleToken ||
                    !rotated
                ) {
                    return;
                }

                scheduleRotationLayout();
            }, delay);
        }
    }

    function scheduleNativePlayerRestore() {
        const token = ++rotationRestoreToken;

        const pulse = () => {
            if (
                token !== rotationRestoreToken ||
                rotated
            ) {
                return;
            }

            /*
             * 회전 CSS를 제거한 뒤 YouTube가 자체 플레이어 크기와
             * video inline geometry를 다시 계산하게 한다.
             */
            window.dispatchEvent(
                new Event('resize')
            );
        };

        requestAnimationFrame(() => {
            pulse();
            requestAnimationFrame(pulse);
        });

        setTimeout(pulse, 120);
        setTimeout(pulse, 500);
    }

    function findRotateToggleReference(button) {
        const host = button?.parentElement;

        if (!host) return null;

        for (const sibling of host.children) {
            if (sibling === button) continue;

            const candidates = [];

            if (sibling instanceof HTMLButtonElement) {
                candidates.push(sibling);
            }

            candidates.push(
                ...sibling.querySelectorAll('button')
            );

            for (const candidate of candidates) {
                const rect =
                    candidate.getBoundingClientRect();

                if (
                    rect.width > 0 &&
                    rect.height > 0
                ) {
                    return candidate;
                }
            }
        }

        return null;
    }

    function syncRotateToggleMetrics() {
        const button =
            document.getElementById(ROTATE_TOGGLE_ID);

        if (!button) return;

        const reference =
            findRotateToggleReference(button);

        if (!reference) return;

        const rect =
            reference.getBoundingClientRect();
        const style =
            getComputedStyle(reference);

        if (!(rect.width > 0 && rect.height > 0)) {
            return;
        }

        /*
         * 좋아요/싫어요 쪽 실제 YouTube 버튼을 측정해
         * 같은 높이/폭/라운드/글자 크기를 사용한다.
         */
        button.style.width = rect.width + 'px';
        button.style.height = rect.height + 'px';
        button.style.minWidth = rect.width + 'px';
        button.style.minHeight = rect.height + 'px';
        button.style.borderRadius = style.borderRadius;
        button.style.fontSize = style.fontSize;
        button.style.lineHeight = style.lineHeight;
    }

    function syncRotateToggle() {
        const button =
            document.getElementById(ROTATE_TOGGLE_ID);

        if (!button) return;

        button.classList.toggle(
            ROTATE_TOGGLE_ON_CLASS,
            rotated
        );

        button.setAttribute(
            'aria-pressed',
            String(rotated)
        );

        const state =
            button.querySelector('.ytpt-rotate-state');

        if (state) {
            state.textContent = rotated ? 'ON' : 'OFF';
        }

        const label =
            'Rotate mode: ' +
            (rotated ? 'ON' : 'OFF');

        button.title = label;
        button.setAttribute('aria-label', label);
    }

    function createRotateToggle() {
        const button = document.createElement('button');

        button.id = ROTATE_TOGGLE_ID;
        button.type = 'button';
        button.innerHTML =
            '<span class="ytpt-rotate-key">R</span>' +
            '<span class="ytpt-rotate-light"></span>' +
            '<span class="ytpt-rotate-state">OFF</span>';

        button.addEventListener(
            'click',
            event => {
                event.preventDefault();
                event.stopPropagation();

                toggleRotation();
            }
        );

        return button;
    }

    function ensureRotateToggle() {
        ensureRotationStyle();

        const host =
            document.querySelector(
                'ytd-watch-metadata #top-level-buttons-computed'
            ) ||
            document.querySelector(
                '#top-level-buttons-computed'
            );

        if (!host) return false;

        let button =
            document.getElementById(ROTATE_TOGGLE_ID);

        if (!button) {
            button = createRotateToggle();
            host.prepend(button);
        } else if (button.parentElement !== host) {
            host.prepend(button);
        }

        syncRotateToggle();
        syncRotateToggleMetrics();

        return true;
    }

    function scheduleRotateToggleInstall() {
        const token = ++rotateToggleInstallToken;
        const delays = [0, 250, 750, 1500, 3000];

        for (const delay of delays) {
            setTimeout(() => {
                if (token !== rotateToggleInstallToken) {
                    return;
                }

                ensureRotateToggle();
            }, delay);
        }
    }

    function setRotated(nextRotated) {
        const root = document.documentElement;

        if (!root) return false;

        rotated = Boolean(nextRotated);

        if (!rotated) {
            storeRotatedState(false);
            cancelRotationSettle();

            root.classList.remove(
                ROTATION_ROOT_CLASS,
                ROTATION_FULLSCREEN_CLASS
            );
            clearRotationVariables(root);
            cancelRotationVerification();

            if (rotationFrame) {
                cancelAnimationFrame(rotationFrame);
                rotationFrame = 0;
            }

            syncRotateToggle();
            scheduleNativePlayerRestore();

            return true;
        }

        rotationRestoreToken += 1;

        if (!ensureRotationStyle()) {
            rotated = false;
            storeRotatedState(false);
            syncRotateToggle();
            return false;
        }

        storeRotatedState(true);
        root.classList.add(ROTATION_ROOT_CLASS);

        /*
         * 영상 메타데이터가 아직 준비되지 않았어도
         * Rotate Mode 자체는 ON 상태로 유지한다.
         * loadedmetadata 및 영상 전환 후 지연 재계산으로
         * 새 영상의 실제 비율/레이아웃에 다시 맞춘다.
         */
        if (updateRotationLayout()) {
            scheduleRotationVerification();
        }

        scheduleRotationSettle();
        syncRotateToggle();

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
        'loadedmetadata',
        event => {
            if (
                rotated &&
                event.target instanceof HTMLVideoElement
            ) {
                scheduleRotationSettle();
            }
        },
        true
    );

    document.addEventListener(
        'yt-navigate-finish',
        () => {
            /*
             * Rotate Mode는 영상 이동으로 끄지 않는다.
             * YouTube SPA 레이아웃이 늦게 정착하는 경우까지
             * 같은 모드로 다시 측정해 창맞춤한다.
             */
            if (rotated) {
                scheduleRotationSettle();
            }

            scheduleRotateToggleInstall();
        },
        true
    );

    document.addEventListener(
        'click',
        event => {
            if (!rotated) return;

            const target =
                event.target instanceof Element
                    ? event.target
                    : event.target?.parentElement;

            if (target?.closest?.('.ytp-size-button')) {
                scheduleRotationLayout();
            }
        },
        true
    );

    document.addEventListener(
        'keyup',
        event => {
            if (
                !rotated ||
                event.code !== 'KeyT' ||
                event.ctrlKey ||
                event.altKey ||
                event.metaKey ||
                isTextInput(event.target)
            ) {
                return;
            }

            scheduleRotationLayout();
        },
        true
    );

    document.addEventListener(
        'fullscreenchange',
        scheduleRotationLayout,
        true
    );

    window.addEventListener(
        'resize',
        () => {
            scheduleRotationLayout();
            syncRotateToggleMetrics();
        },
        false
    );

    window.visualViewport?.addEventListener(
        'resize',
        scheduleRotationLayout,
        false
    );

    if (rotated) {
        /*
         * 같은 탭에서 전체 페이지 이동/새로고침이 발생해도
         * 사용자가 R로 끄기 전까지 Rotate Mode를 복원한다.
         */
        setRotated(true);
    }

    if (document.readyState === 'loading') {
        document.addEventListener(
            'DOMContentLoaded',
            scheduleRotateToggleInstall,
            { once: true }
        );
    } else {
        scheduleRotateToggleInstall();
    }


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

    log('YouTube Tweaks v' + VERSION + ' loaded');
})();

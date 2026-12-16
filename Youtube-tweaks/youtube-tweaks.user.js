// ==UserScript==
// @name         YouTube Tweaks
// @namespace    local.youtube.personal.tools
// @version      1.3.3
// @description  Watch tabs: info, comments, related videos + Shorts redirect + speed ±0.1x + R rotate + AV1 blocking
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

    const VERSION = '1.3.3';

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
    const ROTATION_VERIFY_MAX_PASSES = 6;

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
    let rotationVerificationPass = 0;
    let rotationRestoreToken = 0;
    let rotateToggleInstallToken = 0;
    let rotationScope = null;
    let actionObserver = null;
    let actionWatch = null;

    function clearRotationEffects() {
        const root = document.documentElement;
        rotationScope?.classList.remove('ytpt-active-watch');
        rotationScope = null;
        if (!root) return;
        root.classList.remove(ROTATION_ROOT_CLASS, ROTATION_FULLSCREEN_CLASS);
        clearRotationVariables(root);
    }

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
                ' ytd-watch-flexy.ytpt-active-watch #player {',
            'width: var(' + PLAYER_WIDTH_PROPERTY + ') !important;',
            'height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            'min-width: 0 !important;',
            'min-height: 0 !important;',
            'max-width: var(' + PLAYER_WIDTH_PROPERTY + ') !important;',
            'max-height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            'aspect-ratio: auto !important;',
            'margin-inline: auto !important;',
            '}',

            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy.ytpt-active-watch #player-container,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy.ytpt-active-watch #player-container-outer,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy.ytpt-active-watch #player-container-inner,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy.ytpt-active-watch ytd-player,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy.ytpt-active-watch #ytd-player,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy.ytpt-active-watch #movie_player {',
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
                ' ytd-watch-flexy.ytpt-active-watch #player-theater-container,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy.ytpt-active-watch #player-full-bleed-container,',
            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy.ytpt-active-watch #full-bleed-container {',
            'height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            'min-height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            'max-height: var(' + PLAYER_HEIGHT_PROPERTY + ') !important;',
            '}',

            'html.' + ROTATION_ROOT_CLASS +
                ':not(.' + ROTATION_FULLSCREEN_CLASS + ')' +
                ' ytd-watch-flexy.ytpt-active-watch #player-container-outer {',
            'width: 100% !important;',
            'height: 100% !important;',
            'margin-left: auto !important;',
            'margin-right: auto !important;',
            'padding: 0 !important;',
            '}',

            'html.' + ROTATION_ROOT_CLASS +
                ' ytd-watch-flexy.ytpt-active-watch #movie_player .html5-video-container {',
            'width: 100% !important;',
            'height: 100% !important;',
            '}',

            'html.' + ROTATION_ROOT_CLASS +
                ' ytd-watch-flexy.ytpt-active-watch #movie_player .html5-video-container > video.html5-main-video {',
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
            'display: inline-grid;',
            'place-items: center;',
            'box-sizing: border-box;',
            'width: var(--ytpt-action-size, 36px);',
            'height: var(--ytpt-action-size, 36px);',
            'flex: none;',
            'padding: 0;',
            'border: 1px solid transparent;',
            'border-radius: 50%;',
            'background: var(--yt-spec-badge-chip-background, rgba(127,127,127,.18));',
            'color: var(--yt-spec-text-primary, inherit);',
            'font: 700 14px/1 Roboto, Arial, sans-serif;',
            'cursor: pointer;',
            '}',
            '#' + ROTATE_TOGGLE_ID + ':hover { filter: brightness(1.15); }',
            '#' + ROTATE_TOGGLE_ID + ':focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }',
            '#' + ROTATE_TOGGLE_ID + '.' + ROTATE_TOGGLE_ON_CLASS + ' {',
            'background: #626c32;',
            'border-color: #a0ab59;',
            'color: #fbffd8;',
            '}',
        ].join('\n');

        parent.appendChild(style);

        return true;
    }

    function getWatchFlexy(player = getPlayer()) {
        if (location.pathname !== '/watch') return null;
        const watch = player?.closest('ytd-watch-flexy');
        return watch && !watch.hidden ? watch : null;
    }

    function getLayoutFrame(player) {
        return player?.closest('#player-container-outer') || player;
    }

    function getHorizontalHost(player, layoutFrame) {
        const watch = getWatchFlexy(player);
        if (!watch) return null;
        const selectors = watch.hasAttribute('theater')
            ? ['#full-bleed-container', '#player-theater-container']
            : ['#primary-inner', '#primary'];
        for (const selector of selectors) {
            const host = watch.querySelector(selector);
            if (host?.contains(player) && host.getBoundingClientRect().width > 0) return host;
        }
        return layoutFrame?.parentElement || layoutFrame;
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
            document.fullscreenElement?.contains(player) ||
            player?.closest?.('ytd-watch-flexy[fullscreen]')
        );
    }

    function availablePortraitFrame(player, layoutFrame) {
        const viewport = viewportBounds();
        const anchor =
            getWatchFlexy(player)?.querySelector('#player') ||
            layoutFrame ||
            player;

        const anchorRect = anchor.getBoundingClientRect();
        // Moving down to the comments must not make the player taller.
        const pageTop = Math.max(viewport.top, anchorRect.top + window.scrollY);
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
                viewport.bottom - pageTop
            )
        );

        return {
            width: maxWidth,
            height: maxHeight,
            left: safeLeft,
            right: safeRight,
            bottom: viewport.bottom,
        };
    }

    function updateRotationLayout() {
        if (!rotated) return false;

        const root = document.documentElement;
        const player = getPlayer();
        const video = getVideo(player);
        const layoutFrame = getLayoutFrame(player);

        const watch = getWatchFlexy(player);
        if (rotationScope !== watch) clearRotationEffects();
        if (!root || !watch || !video || !layoutFrame) return false;

        const sourceAspect = readSourceAspect(video);

        if (!(sourceAspect > 0)) {
            return false;
        }

        const rotatedAspect = 1 / sourceAspect;
        const fullscreen = isFullscreenPlayer(player);

        rotationScope = watch;
        rotationScope.classList.add('ytpt-active-watch');
        root.classList.add(ROTATION_ROOT_CLASS);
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
        if (rotationVerificationFrame) {
            cancelAnimationFrame(rotationVerificationFrame);
            rotationVerificationFrame = 0;
        }

        rotationVerificationPass = 0;
    }

    function verifyRotationLayoutOnce() {
        if (!rotated) return true;

        const root = document.documentElement;
        const player = getPlayer();
        const video = getVideo(player);
        const layoutFrame = getLayoutFrame(player);

        if (!root || !player || !video || !layoutFrame) {
            return true;
        }

        const sourceAspect = readSourceAspect(video);

        if (!(sourceAspect > 0)) {
            return true;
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

            return true;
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
            return true;
        }

        const overflowRight =
            playerRect.right - available.right;
        const bottomDelta =
            available.bottom - (playerRect.bottom + window.scrollY);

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

        /*
         * 이번 프레임에서 보정값을 적용했다.
         * 실제 플레이어 하단이 0.5px 이내로 들어왔는지는
         * 다음 프레임의 레이아웃 결과를 다시 측정해 판정한다.
         */
        return false;
    }

    function scheduleRotationVerification() {
        if (!rotated || rotationVerificationFrame) {
            return;
        }

        rotationVerificationFrame =
            requestAnimationFrame(() => {
                rotationVerificationFrame = 0;

                if (!rotated) {
                    rotationVerificationPass = 0;
                    return;
                }

                const stable =
                    verifyRotationLayoutOnce();

                if (stable) {
                    rotationVerificationPass = 0;
                    return;
                }

                rotationVerificationPass += 1;

                if (
                    rotationVerificationPass <
                    ROTATION_VERIFY_MAX_PASSES
                ) {
                    scheduleRotationVerification();
                } else {
                    rotationVerificationPass = 0;
                }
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

    function scheduleNativePlayerRestore() {
        const token = ++rotationRestoreToken;
        const player = getPlayer();
        const page = location.href;

        const pulse = () => {
            if (
                token !== rotationRestoreToken ||
                location.href !== page || getPlayer() !== player || rotated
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

    function syncRotateToggle() {
        const button = document.getElementById(ROTATE_TOGGLE_ID);
        if (!button) return;
        button.classList.toggle(ROTATE_TOGGLE_ON_CLASS, rotated);
        button.setAttribute('aria-pressed', String(rotated));
        button.title = 'Rotate video (R): ' + (rotated ? 'ON' : 'OFF');
    }

    function resizeRotateButton(button, host) {
        const candidates = Array.from(host.querySelectorAll('button'))
            .filter(candidate => candidate !== button)
            .map(candidate => candidate.getBoundingClientRect())
            .filter(rect => rect.height > 0 && rect.width > 0);
        const reference = candidates.find(rect => Math.abs(rect.width - rect.height) < 1) || candidates[0];
        if (reference) button.style.setProperty('--ytpt-action-size', reference.height + 'px');
        else button.style.removeProperty('--ytpt-action-size');
    }

    function createRotateToggle() {
        const button = document.createElement('button');
        button.id = ROTATE_TOGGLE_ID;
        button.type = 'button';
        button.textContent = 'R';
        button.setAttribute('aria-label', 'Rotate video');
        button.addEventListener('click', event => {
            event.preventDefault();
            event.stopPropagation();
            toggleRotation();
        });
        return button;
    }

    function ensureRotateToggle() {
        const watch = getWatchFlexy();
        if (watch !== actionWatch) {
            actionObserver?.disconnect();
            actionObserver = null;
            actionWatch = watch;
        }
        const metadata = watch?.querySelector('ytd-watch-metadata');
        const host = metadata?.querySelector('#top-level-buttons-computed');
        let button = document.getElementById(ROTATE_TOGGLE_ID);
        if (!host) button?.remove();
        else if (host !== button?.parentElement) {
            ensureRotationStyle();
            button ??= createRotateToggle();
            host.prepend(button);
        }
        if (host && button) {
            syncRotateToggle();
            resizeRotateButton(button, host);
        }
        if (!actionObserver && watch && typeof MutationObserver === 'function') {
            // Observe only Watch's metadata/action subtree, not comments or the entire document.
            const target = metadata?.parentElement || watch.querySelector('#below');
            if (target && target !== watch) {
                actionObserver = new MutationObserver(records => {
                    // Ignore our own insert, removal and movement.
                    const changed = records.some(record => {
                        // A removed own button is relevant only if it really left this row.
                        if (host?.isConnected && !host.contains(button)) return true;
                        return [...record.addedNodes, ...record.removedNodes].some(node =>
                            node instanceof Element && node.id !== ROTATE_TOGGLE_ID &&
                            (node.matches('ytd-watch-metadata, #top-level-buttons-computed') ||
                             node.querySelector('ytd-watch-metadata, #top-level-buttons-computed'))
                        );
                    });
                    if (changed) ensureRotateToggle();
                });
                actionObserver.observe(target, {childList: true, subtree: true});
            }
        }
        return Boolean(host);
    }

    function scheduleRotateToggleInstall() {
        const token = ++rotateToggleInstallToken;
        const page = location.href;
        ensureRotateToggle();
        for (const delay of [250, 750, 1500, 3000]) {
            setTimeout(() => {
                if (token === rotateToggleInstallToken && location.href === page) ensureRotateToggle();
            }, delay);
        }
    }

    function setRotated(nextRotated) {
        const root = document.documentElement;

        if (!root) return false;

        rotated = Boolean(nextRotated);

        if (!rotated) {
            storeRotatedState(false);

            clearRotationEffects();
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
        /*
         * 영상 메타데이터가 아직 준비되지 않았어도
         * Rotate Mode 자체는 ON 상태로 유지한다.
         * loadedmetadata 및 영상 전환 후 지연 재계산으로
         * 새 영상의 실제 비율/레이아웃에 다시 맞춘다.
         */
        if (updateRotationLayout()) {
            rotationVerificationPass = 0;
            scheduleRotationVerification();
        }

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

            if (!getWatchFlexy(player) || !isPlayerFocused(player)) return;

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
                event.target === getVideo()
            ) {
                scheduleRotationLayout();
            }
        },
        true
    );

    document.addEventListener('yt-navigate-start', () => {
        rotateToggleInstallToken += 1;
        rotationRestoreToken += 1;
        actionObserver?.disconnect();
        actionObserver = null;
        actionWatch = null;
        document.getElementById(ROTATE_TOGGLE_ID)?.remove();
        clearRotationEffects();
        cancelRotationVerification();
        if (rotationFrame) cancelAnimationFrame(rotationFrame);
        rotationFrame = 0;
    }, true);

    document.addEventListener(
        'yt-navigate-finish',
        () => {
            /*
             * Rotate Mode는 영상 이동으로 끄지 않는다.
             * 새 영상 레이아웃을 계산한 뒤 실제 하단 오차가
             * 남는 동안에만 제한된 프레임 수만큼 재확인한다.
             */
            if (rotated) {
                scheduleRotationLayout();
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
            const button = document.getElementById(ROTATE_TOGGLE_ID);
            if (button?.parentElement) resizeRotateButton(button, button.parentElement);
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
       5. WATCH TABS — one native panel at a time
       ========================================================= */

    function installWatchTabs() {
        if (typeof MutationObserver !== 'function' || window !== window.top) return;

        const id = 'ytpt-watch-tabs';
        const conflict = '#right-tabs, #tab-comments, [tyt-tab-content], [tyt-comments-area], secondary-wrapper.tabview-secondary-wrapper';
        const marker = 'data-ytpt-pane';
        const definitions = [
            {key: 'info', label: '정보', selector: '#description',
                icon: 'M9 2a7 7 0 1 0 .01 0M9 8v5M9 5.5v.1'},
            {key: 'comments', label: '댓글', selector: 'ytd-comments#comments',
                icon: 'M2 3h14v10H9l-4 3v-3H2ZM5 7h8M5 10h5'},
            {key: 'videos', label: '동영상', selector: '#related',
                icon: 'M2 3h14v12H2ZM7.5 6.5l4 2.5-4 2.5Z'},
        ];

        let current = null;
        let frame = 0;
        let navigating = false;
        let failedVideo = null;
        let choice = null;
        const observer = new MutationObserver(schedule);
        const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;

        // Late loading and SPA hydration: react to the few elements we actually need.
        const structural = 'ytd-watch-flexy, #below, #primary-inner, #secondary-inner, #movie_player, ytd-watch-metadata, ' +
            '#description, #description-inner, ytd-text-inline-expander, ytd-comments#comments, ' +
            'ytd-comments-header-renderer, ytd-comment-thread-renderer, ytd-continuation-item-renderer, ' +
            'ytd-message-renderer, #related, ytd-watch-next-secondary-results-renderer, ytd-engagement-panel-section-list-renderer, ' + conflict;
        const changes = new MutationObserver(records => {
            for (const change of records) {
                if (change.type === 'attributes') {
                    if (change.target.matches(structural) || change.target === document.documentElement) {
                        schedule();
                        return;
                    }
                    continue;
                }
                for (const node of [...change.addedNodes, ...change.removedNodes]) {
                    if (node.nodeType === 1 && (node.matches(structural) ||
                        (node.childElementCount && node.querySelector(structural)))) {
                        schedule();
                        return;
                    }
                }
            }
        });

        function unique(root, selector) {
            const nodes = root?.querySelectorAll(selector);
            return nodes?.length === 1 ? nodes[0] : null;
        }

        function owner() {
            if (location.pathname !== '/watch' || document.fullscreenElement ||
                document.documentElement.hasAttribute('tabview-loaded') ||
                document.querySelector(conflict)) return null;
            const watch = unique(document, 'ytd-watch-flexy:not([hidden])');
            const video = new URL(location.href).searchParams.get('v');
            if (!watch || !video || watch.getAttribute('video-id') !== video ||
                watch.matches('[fullscreen], [is-live], [is-live-now], [is-gaming]') ||
                watch.closest('[hidden]') || watch.querySelector('#movie_player.ytp-live')) return null;
            return watch;
        }

        function inColumns(primary, sidebar) {
            const left = primary.getBoundingClientRect();
            const right = sidebar.getBoundingClientRect();
            return left.width > 0 && right.width >= 300 &&
                (left.right <= right.left + 1 || right.right <= left.left + 1);
        }

        function commentsReady(node) {
            return node && !node.querySelector('ytd-message-renderer') &&
                node.querySelector('ytd-comments-header-renderer, ytd-comment-thread-renderer, ytd-continuation-item-renderer');
        }

        function layout(watch) {
            const primary = unique(watch, '#primary-inner');
            const sidebar = unique(watch, '#secondary-inner');
            const meta = unique(primary, 'ytd-watch-metadata');
            if (!primary || !meta) return null;
            const theater = watch.hasAttribute('theater');
            if (!theater && !watch.hasAttribute('is-single-column') && sidebar && inColumns(primary, sidebar)) {
                return {mode:'wide', primary, sidebar, meta, host:sidebar};
            }

            // A narrow standard watch page puts the originals below the player. Await
            // the official media layout when the two columns are still settling.
            if (!theater && watch.hasAttribute('is-two-columns_') && !watch.hasAttribute('is-single-column')) return null;
            const below = unique(primary, '#below');
            if (!below?.contains(meta) || below.clientWidth < 250) return null;
            const player = theater ? unique(watch, '#movie_player') : null;
            if (theater && (!player || player.closest('[hidden]') ||
                player.getBoundingClientRect().width < 250)) return null;
            let after = meta;
            while (after.parentNode !== below) after = after.parentElement;
            // Theater keeps the full-bleed player; the dock sits with the metadata,
            // whether YouTube keeps recommendations on the right or below.
            return {mode:theater ? 'theater' : 'single', primary, sidebar, meta, host:below, after, player};
        }

        function relatedReady(node) {
            return node && (node.matches('ytd-watch-next-secondary-results-renderer') ||
                node.querySelector('ytd-watch-next-secondary-results-renderer'));
        }

        function findRelated(view) {
            if (view.mode === 'wide') {
                // There is also a hidden #related under YouTube's #related-skeleton.
                const node = unique(view.sidebar, ':scope > #related');
                return relatedReady(node) ? node : null;
            }
            // At the responsive boundary YouTube may expose two copies briefly.
            const scopes = view.mode === 'theater' && view.sidebar ? [view.host, view.sidebar] : [view.host];
            const candidates = new Set(scopes.flatMap(scope => [...scope.querySelectorAll('#related')]).filter(node =>
                !node.closest('#related-skeleton, [hidden], [aria-hidden="true"]') &&
                !node.parentElement.closest('#related') && relatedReady(node) &&
                node.getBoundingClientRect().width > 0));
            return candidates.size === 1 ? candidates.values().next().value : null;
        }

        function nativeParts(watch, view) {
            const {primary, meta} = view;
            const info = unique(meta, '#description');
            const comments = unique(primary, 'ytd-comments#comments');
            const videos = findRelated(view);
            if (!info?.querySelector('ytd-text-inline-expander, #description-inline-expander, #description-inner') ||
                !comments || !videos) return null;
            const parts = [info, comments, videos];
            if (parts.some(el => el.hasAttribute(marker) || el.closest('[hidden], [aria-hidden="true"]') ||
                el.contains(document.activeElement) || !el.getBoundingClientRect().height) ||
                !commentsReady(comments)) return null;
            return {watch, ...view, video: watch.getAttribute('video-id'), parts};
        }

        function makeDock() {
            const dock = document.createElement('section');
            dock.id = id;
            const style = document.createElement('style');
            style.textContent = [
                '#ytpt-watch-tabs {',
                '  width:100%; min-width:0; box-sizing:border-box; margin-block:0 16px;',
                '  border:1px solid var(--yt-spec-10-percent-layer, #8884); border-radius:14px;',
                '  background:var(--yt-spec-base-background, Canvas); color:var(--yt-spec-text-primary, CanvasText);',
                '}',
                '#ytpt-watch-tabs > [role=tablist] {',
                '  display:grid; grid-template-columns:repeat(3,minmax(0,1fr));',
                '  border-radius:13px 13px 0 0; background:var(--yt-spec-badge-chip-background, #8882);',
                '}',
                '#ytpt-watch-tabs [role=tablist] > button.ytpt-tab {',
                '  display:flex; align-items:center; justify-content:center; gap:6px; min-width:0;',
                '  font:600 14px/1.25 Roboto,Arial,sans-serif; color:var(--yt-spec-text-secondary, currentColor);',
                '  padding:0 4px; height:46px; border:0; background:transparent; cursor:pointer;',
                '}',
                '#ytpt-watch-tabs [role=tablist] > button.ytpt-tab[aria-selected=true] {',
                '  color:inherit; box-shadow:inset 0 -2px var(--yt-spec-red-indicator, #ff3344);',
                '}',
                '#ytpt-watch-tabs button.ytpt-tab:hover { background:var(--yt-spec-10-percent-layer, #8882); }',
                '#ytpt-watch-tabs button.ytpt-tab:focus-visible { outline:2px solid currentColor; outline-offset:-4px; }',
                '#ytpt-watch-tabs button.ytpt-tab > svg { flex:none; }',
                '#ytpt-watch-tabs button.ytpt-tab > span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }',
                '#ytpt-watch-tabs > [role=tabpanel] {',
                '  box-sizing:border-box; margin:8px; min-width:0; pointer-events:none;',
                '}',
                '#ytpt-watch-tabs:is([data-layout=single],[data-layout=theater]) { margin-block-start:12px; }',
                '#ytpt-watch-tabs[data-layout=theater] { position:relative; }',
                '#ytpt-watch-tabs:is([data-layout=single],[data-layout=theater]) > [role=tablist] {',
                '  position:relative; z-index:2;',
                '}',
                '#ytpt-watch-tabs:is([data-layout=single],[data-layout=theater]) button.ytpt-tab {',
                '  gap:4px; font-size:13px;',
                '}',
                '#ytpt-watch-tabs > [role=tabpanel][hidden] { display:none; }',
                'ytd-watch-flexy #primary:has([data-ytpt-pane="on"]),',
                'ytd-watch-flexy[theater] #secondary:has([data-ytpt-pane="on"]) { z-index:1; }',
                // YouTube computes an inline left offset while the description may be collapsed.
                '#description[data-ytpt-pane="on"] #description-inline-expander > #expand {',
                '  position:static; width:fit-content;',
                '}',
                // Keep all three renderers under their original YouTube controllers.
                // Do not force any hidden native UI back into view.
                'ytd-watch-flexy :is(#primary-inner,#secondary-inner) [data-ytpt-pane="off"] { display:none; }',
                'ytd-watch-flexy :is(#primary-inner,#secondary-inner) [data-ytpt-pane="on"] {',
                '  position:absolute; top:0; left:0; right:auto; bottom:auto; z-index:1;',
                '  box-sizing:border-box; min-width:0 !important; max-width:none; margin:0;',
                '  max-height:calc(100dvh - 136px); overflow:auto; scrollbar-width:thin; overflow-wrap:anywhere;',
                '}',
            ].join('\n');
            const bar = document.createElement('div');
            bar.setAttribute('role', 'tablist');
            bar.setAttribute('aria-label', '동영상 상세');
            dock.append(style, bar);
            return {dock, bar, style};
        }

        function makeSlot(state, node, index) {
            const {key, label, selector, icon} = definitions[index];
            const button = document.createElement('button');
            button.type = 'button';
            button.id = id + '-tab-' + key;
            button.className = 'ytpt-tab';
            button.setAttribute('role', 'tab');
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('width', '18');
            svg.setAttribute('height', '18');
            svg.setAttribute('viewBox', '0 0 18 18');
            svg.setAttribute('aria-hidden', 'true');
            const path = document.createElementNS(svg.namespaceURI, 'path');
            for (const [attribute, value] of Object.entries({
                d: icon, fill: 'none', stroke: 'currentColor',
                'stroke-width': '1.6', 'stroke-linejoin': 'round', 'stroke-linecap': 'round'
            })) path.setAttribute(attribute, value);
            svg.append(path);
            const text = document.createElement('span');
            text.textContent = label;
            button.append(svg, text);
            const panel = document.createElement('div');
            panel.id = id + '-panel-' + key;
            panel.setAttribute('role', 'tabpanel');
            panel.setAttribute('aria-labelledby', button.id);
            panel.setAttribute('aria-owns', node.id);
            button.setAttribute('aria-controls', panel.id);
            button.addEventListener('click', event => {
                select(state, index);
                if (key === 'info' && event.isTrusted && state === current && !state.expandFrame) {
                    // Only a real click (including Enter/Space on this button), not
                    // restoration, layout hydration or arrow-key focus changes.
                    state.expandFrame = requestAnimationFrame(() => expandInfo(state));
                }
            });
            state.bar.append(button);
            state.dock.append(panel);
            return {
                node, panel, button, text, selector, parent: node.parentNode,
            };
        }

        function select(state, index) {
            if (state !== current) return;
            state.active = index;
            choice = {watch:state.watch, video:state.video, index};
            state.slots.forEach(({button, panel, node}, i) => {
                const active = index === i;
                button.setAttribute('aria-selected', String(active));
                button.tabIndex = active ? 0 : -1;
                panel.hidden = !active;
                node.setAttribute(marker, active ? 'on' : 'off');
            });
            schedule();
        }

        function expandInfo(state) {
            state.expandFrame = 0;
            if (state !== current || state.active !== 0 || owner() !== state.watch) return;
            const expander = unique(state.slots[0].node, 'ytd-text-inline-expander#description-inline-expander');
            const button = unique(expander, ':scope > #expand:is(button, tp-yt-paper-button, [role="button"])');
            const collapse = unique(expander, ':scope > #collapse');
            if (!button || expander.matches('[is-expanded], [expanded]') ||
                button.matches('[disabled], [aria-disabled="true"], [aria-expanded="true"]') ||
                button.closest('[hidden], [aria-hidden="true"]') ||
                !button.getClientRects().length || collapse?.getClientRects().length) return;
            button.click();
        }

        function updateCount(state) {
            const {node, text, button} = state.slots[1];
            const raw = node.querySelector('ytd-comments-header-renderer #count, ytd-comments-header-renderer #count-text')?.textContent || '';
            const count = raw.match(/\p{N}[\p{N},.\u00a0\u202f]*(?:만|천|억|[KMB])?/iu)?.[0];
            const label = count ? '댓글 ' + count : '댓글';
            if (button.getAttribute('aria-label') !== label) {
                button.setAttribute('aria-label', label);
                button.title = label;
                text.textContent = label;
            }
        }

        // A visual slot in the sidebar reserves exactly the space occupied by its native
        // panel. Reparenting breaks the description controller and responsive #related.
        // Keep geometry in our own stylesheet, not in native inline styles.
        function centerTheaterDock(state) {
            const {dock, sidebar} = state;
            const side = sidebar?.closest('#secondary') || sidebar;
            const panels = side?.querySelectorAll(
                'ytd-engagement-panel-section-list-renderer[visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]');
            if (panels && [...panels].some(panel =>
                !panel.closest('[hidden], [aria-hidden="true"]') && panel.getClientRects().length)) {
                // Leave the right column available for YouTube's own transcript and similar tools.
                dock.style.removeProperty('left');
                dock.style.removeProperty('max-width');
                return true;
            }
            const player = state.player.getBoundingClientRect();
            const edge = document.documentElement.clientWidth || innerWidth;
            const left = Math.max(player.left, 0);
            const right = Math.min(player.right, edge);
            const fit = Math.floor(right - left);
            if (fit < 250 || !state.host.clientWidth) return false;

            // Retain the readable width of the metadata column. Only our own box
            // shifts, so YouTube's title, action rows and video stay put.
            const limit = fit + 'px';
            if (dock.style.maxWidth !== limit) dock.style.maxWidth = limit;
            const box = dock.getBoundingClientRect();
            const dx = (left + right - box.left - box.right) / 2;
            if (Math.abs(dx) > 0.5) dock.style.left = ((parseFloat(dock.style.left) || 0) + dx) + 'px';
            return true;
        }

        function align(state) {
            if (state.mode === 'theater' && !centerTheaterDock(state)) return false;
            const {panel, node} = state.slots[state.active];
            const target = panel.getBoundingClientRect();
            const rule = state.rule;
            if (!target.width || !rule) return false;
            const width = target.width + 'px';
            if (rule.width !== width) rule.width = width;

            let rect = node.getBoundingClientRect();
            if (!rect.width || !rect.height || Math.abs(rect.width - target.width) > 2) return false;
            const dx = target.left - rect.left;
            const dy = target.top - rect.top;
            if (Math.abs(dx) > 0.5) rule.left = (parseFloat(rule.left) + dx) + 'px';
            if (Math.abs(dy) > 0.5) rule.top = (parseFloat(rule.top) + dy) + 'px';
            rect = node.getBoundingClientRect();
            if (Math.abs(rect.left - target.left) > 2 || Math.abs(rect.top - target.top) > 2) return false;
            // On a different stacking layout never leave a blank placeholder over native controls.
            const x = rect.left + rect.width / 2;
            const y = rect.top + Math.min(30, rect.height / 2);
            if (rect.height > 1 && x >= 0 && x < innerWidth && y >= 0 && y < innerHeight) {
                const hit = document.elementFromPoint(x, y);
                if (state.dock.contains(hit) || hit === state.host || hit === state.host.parentNode) return false;
            }
            const height = Math.ceil(rect.height) + 'px';
            if (panel.style.height !== height) panel.style.height = height;
            return true;
        }

        function restore() {
            const state = current;
            if (!state) return;
            current = null;
            if (state.expandFrame) cancelAnimationFrame(state.expandFrame);
            resize?.disconnect();
            observer.disconnect();
            // Dropping the scoped sheet alone restores native CSS, even if the host
            // replaced a renderer, the original column or the entire watch page.
            state.dock.remove();
            for (const slot of state.slots) slot.node.removeAttribute(marker);
            for (const el of state.watch.querySelectorAll('[' + marker + ']')) el.removeAttribute(marker);
        }

        function bind(state) {
            const {watch, sidebar, primary, dock, bar, slots} = state;
            // Only direct ancestry, not the constantly changing player or comment list.
            const ancestors = new Set();
            for (const el of [primary, sidebar, state.host, dock, bar, ...slots.flatMap(s => [s.node, s.parent, s.panel])]) {
                for (let p = el; p && !ancestors.has(p); p = p.parentElement) ancestors.add(p);
            }
            for (const el of ancestors) {
                observer.observe(el, {
                    childList: true, attributes: true,
                    attributeFilter: ['hidden', 'aria-hidden', 'video-id', 'fullscreen', 'theater',
                        'is-two-columns_', 'is-single-column', 'is-live', 'is-live-now', 'is-gaming', 'tabview-loaded',
                        'tyt-comments-area'],
                });
            }
            const counter = slots[1].node.querySelector('ytd-comments-header-renderer');
            if (counter) observer.observe(counter, {subtree: true, childList: true, characterData: true});
            state.counter = counter;
            if (sidebar) resize?.observe(sidebar);
            resize?.observe(watch);
            resize?.observe(primary);
            if (state.player) resize?.observe(state.player);
            for (const {node} of slots) resize?.observe(node);
        }

        function mount(parts) {
            const state = {...parts, ...makeDock()};
            state.slots = state.parts.map((node, i) => makeSlot(state, node, i));
            state.bar.addEventListener('keydown', event => {
                if (state !== current || event.altKey || event.ctrlKey || event.metaKey) return;
                const size = state.slots.length;
                const index = {
                    Home: 0, End: size - 1,
                    ArrowRight: (state.active + 1) % size, ArrowLeft: (state.active + size - 1) % size,
                }[event.key];
                if (!Number.isInteger(index)) return;
                consumeShortcut(event);
                select(state, index);
                state.slots[index].button.focus();
            });

            current = state;
            state.dock.dataset.layout = state.mode;
            if (state.mode === 'wide') state.slots[2].node.before(state.dock);
            else state.after.after(state.dock);
            const rules = state.style.sheet?.cssRules;
            state.rule = rules?.[rules.length - 1]?.style;
            const index = choice?.watch === state.watch && choice.video === state.video ? choice.index : 0;
            select(state, index);
            if (!align(state)) throw new Error('Cannot align native watch content.');
            updateCount(state);
            bind(state);
        }

        function intact(state) {
            if (!state.dock.isConnected || state.dock.parentNode !== state.host ||
                state.bar.parentNode !== state.dock || state.style.parentNode !== state.dock ||
                !state.bar.offsetHeight || !state.dock.offsetWidth) return false;
            if (state.after && state.after.nextElementSibling !== state.dock) return false;
            return state.slots.every(({node, panel, parent, button, selector}, i) =>
                state.watch.contains(parent) && node.parentNode === parent &&
                !parent.closest('[hidden], [aria-hidden="true"]') &&
                unique(parent, ':scope > ' + selector) === node &&
                button.parentNode === state.bar && panel.parentNode === state.dock &&
                node.getAttribute(marker) === (state.active === i ? 'on' : 'off') &&
                !node.matches('[hidden], [aria-hidden="true"]') &&
                (state.active === i || !node.getClientRects().length)
            );
        }

        function reconcile() {
            frame = 0;
            if (navigating) return;
            const watch = owner();
            const view = watch && layout(watch);
            if (current) {
                const state = current;
                if (watch !== state.watch || watch.getAttribute('video-id') !== state.video ||
                    !view || view.mode !== state.mode || view.host !== state.host ||
                    view.after !== state.after || view.player !== state.player ||
                    // YouTube, not this script, moves its recommendations at breakpoints.
                    state.slots[2].node.parentNode !== state.slots[2].parent) {
                    restore();
                } else if (!intact(state) || !align(state) ||
                    !commentsReady(state.slots[1].node)) {
                    failedVideo = state.video;
                    restore();
                } else {
                    const counter = state.slots[1].node.querySelector('ytd-comments-header-renderer');
                    if (counter !== state.counter) {
                        observer.disconnect();
                        bind(state);
                    }
                    updateCount(state);
                    return;
                }
            }
            if (!view || watch.getAttribute('video-id') === failedVideo || document.getElementById(id)) return;
            const parts = nativeParts(watch, view);
            if (parts) mount(parts);
        }

        function schedule() {
            if (frame || navigating) return;
            frame = requestAnimationFrame(() => {
                try {
                    reconcile();
                } catch (error) {
                    failedVideo = (current?.watch || getWatchFlexy())?.getAttribute('video-id');
                    restore();
                    log('Watch tabs: using native layout.', error);
                }
            });
        }

        function stop() {
            navigating = true;
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
            failedVideo = null;
            choice = null;
            changes.disconnect();
            restore();
        }

        function start() {
            navigating = false;
            changes.disconnect();
            if (location.pathname === '/watch' && document.documentElement) {
                changes.observe(document.documentElement, {
                    subtree: true, childList: true, attributes: true,
                    attributeFilter: ['hidden', 'aria-hidden', 'video-id', 'theater', 'fullscreen',
                        'is-two-columns_', 'is-single-column', 'is-live', 'is-live-now', 'is-gaming', 'tabview-loaded', 'tyt-comments-area', 'visibility'],
                });
            }
            schedule();
        }

        document.addEventListener('yt-navigate-start', stop, true);
        document.addEventListener('yt-navigate-finish', start, true);
        window.addEventListener('pagehide', stop);
        window.addEventListener('pageshow', start);
        window.addEventListener('resize', schedule);
        document.addEventListener('fullscreenchange', schedule);
        // A mode change may leave a native form/action focused. Keep it in place
        // until the user leaves, then try the new layout without polling.
        document.addEventListener('focusout', event => {
            if (!current && location.pathname === '/watch' && event.target instanceof Element &&
                event.target.closest('ytd-comments#comments, ytd-watch-metadata #description, ytd-watch-flexy #related')) {
                schedule();
            }
        }, true);
        document.addEventListener('yt-page-data-updated', schedule, true);
        document.addEventListener('DOMContentLoaded', start, {once: true});
        if (document.readyState !== 'loading') start();
    }

    installWatchTabs();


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

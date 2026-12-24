// ==UserScript==
// @name         纯文本网址自动转可点击链接（优化版）
// @namespace    https://example.com/linkify
// @version      1.1.1
// @description  识别裸网址，遇到中文破折号、中文标点自动截断，不把注释文字带进链接
// @author       Doubao
// @match        *://*/*
// @grant        none
// @run-at       document-idle
// @license      MIT
// @homepageURL  https://github.com/Apingkk/gh-star-tags
// @supportURL   https://github.com/Apingkk/gh-star-tags/issues
// ==/UserScript==

(function () {
    'use strict';

    // 正则：遇到 空格、< > " ' 以及中文标点、长破折号就停止匹配
    const URL_REGEX = /\b((?:https?:\/\/|www\.)[^\s<>"'，。、；：？！—–）】」』]+)/gi;

    const SKIP_TAGS = new Set([
        'A', 'SCRIPT', 'STYLE', 'CODE', 'PRE',
        'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'
    ]);
    // 跳过网页翻译脚本插入的译文块及其隐藏原文，避免重复扫描
    const SKIP_SELECTOR = '.pt-trans, .pt-block, .pt-inline, .pt-hide, .pt-orig, [translate="no"]';

    function normalizeUrl(raw) {
        if (/^www\./i.test(raw)) {
            return 'https://' + raw;
        }
        return raw;
    }

    function linkifyTextNode(textNode) {
        const text = textNode.nodeValue;
        if (!text || !URL_REGEX.test(text)) return;

        URL_REGEX.lastIndex = 0;
        const frag = document.createDocumentFragment();
        let lastIndex = 0;
        let match;

        while ((match = URL_REGEX.exec(text)) !== null) {
            const matchStart = match.index;
            const matchEnd = matchStart + match[0].length;

            if (matchStart > lastIndex) {
                frag.appendChild(document.createTextNode(text.slice(lastIndex, matchStart)));
            }

            const url = normalizeUrl(match[0]);
            const a = document.createElement('a');
            a.href = url;
            a.textContent = match[0];
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            frag.appendChild(a);

            lastIndex = matchEnd;
        }

        if (lastIndex < text.length) {
            frag.appendChild(document.createTextNode(text.slice(lastIndex)));
        }

        textNode.parentNode.replaceChild(frag, textNode);
    }

    function walkAndLinkify(root) {
        const walker = document.createTreeWalker(
            root,
            NodeFilter.SHOW_TEXT,
            {
                acceptNode(node) {
                    if (!node.nodeValue || !node.nodeValue.trim()) {
                        return NodeFilter.FILTER_REJECT;
                    }
                    const parent = node.parentNode;
                    if (SKIP_TAGS.has(parent.tagName)) {
                        return NodeFilter.FILTER_REJECT;
                    }
                    if (parent.closest && parent.closest(SKIP_SELECTOR)) {
                        return NodeFilter.FILTER_REJECT;
                    }
                    return NodeFilter.FILTER_ACCEPT;
                }
            }
        );

        const textNodes = [];
        let node;
        while ((node = walker.nextNode())) {
            textNodes.push(node);
        }
        textNodes.forEach(linkifyTextNode);
    }

    walkAndLinkify(document.body);

    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            mutation.addedNodes.forEach((node) => {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    walkAndLinkify(node);
                } else if (node.nodeType === Node.TEXT_NODE) {
                    linkifyTextNode(node);
                }
            });
        });
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
})();
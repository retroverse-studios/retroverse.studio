/* ═══════════════════════════════════════
   RetroVerse Studios — Multi-Mode Engine
   Boot, mode switching, terminal, BBS,
   world map, matrix rain, doom HUD,
   idle hints, easter eggs
   ═══════════════════════════════════════ */

(function () {
    'use strict';

    var REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Every display mode, and the ones a reboot may land on (never the plain page)
    var MODES = ['map', 'terminal', 'bbs', 'forum', 'plain'];
    var RANDOM_MODES = ['map', 'terminal', 'bbs', 'forum'];

    // No mailing list yet — flip to true (and re-enable the section + nav link
    // in index.html, pointing the form at a real endpoint) to bring it back
    var NEWSLETTER_ENABLED = false;

    // ═══ STATE ═══
    var state = {
        mode: 'boot',
        xp: 0,
        explored: new Set(),
        commandHistory: [],
        historyIndex: -1,
        panelsVisible: true,
        idleTimer: null,
        idleCount: 0,
        matrixAnim: null,
        matrixResize: null,
        hackerAnim: null,
        statsAnim: null,
        konamiProgress: 0,
        visitorNumber: 0
    };

    // ═══ CONTENT DATA ═══
    // The game and tool cards in index.html are the only copy of this content.
    // Every mode (terminal, BBS, forum) reads it from those cards, so to add or
    // change a product, edit its <article class="card"> in index.html and nothing here.
    function readCards(attr) {
        function text(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
        function list(card, sel) {
            return Array.prototype.map.call(card.querySelectorAll(sel), text);
        }
        return Array.prototype.map.call(document.querySelectorAll('article.card[data-' + attr + ']'), function (card) {
            var link = card.querySelector('a.cta');
            var tags = list(card, '.tags .tag').join(', ');
            return {
                id: card.getAttribute('data-' + attr),
                name: text(card.querySelector('h3')),
                status: text(card.querySelector('.badge')).toUpperCase(),
                desc: text(card.querySelector('.card-body > p')),
                features: list(card, '.features li'),
                platforms: tags,                      // games call the tags platforms
                tech: tags,                           // tools call them tech
                url: link ? link.href : '',
                cta: text(link) || 'View'
            };
        });
    }

    var GAMES = readCards('game');
    var TOOLS = readCards('tool');
    var BOOKS = readCards('book');

    var IDLE_HINTS = [
        '[SYSTEM] Try typing "help" for available commands.',
        '[SYSTEM] Type "games" to see our game catalog.',
        '[SYSTEM] Curious about a game? Try "play 1" through "play 4".',
        '[SYSTEM] Type "about" to learn about the studio.',
        '[SYSTEM] Press TAB to toggle the side panels.',
        '[SYSTEM] Press ESC to switch display modes.',
        '[SYSTEM] Type "tools" to see our development tools.',
        '[SYSTEM] Type "ascii" for a surprise.',
        '[SYSTEM] Try "matrix" to toggle the matrix rain.',
        '[SYSTEM] Type "mode map" or "mode bbs" to switch views.',
        '[SYSTEM] All our games are open source and free!',
        '[SYSTEM] Type "subscribe" to join the newsletter.',
        '[SYSTEM] Try the Konami code... up up down down left right left right b a',
        '[SYSTEM] You are visitor #{visitor} to this reality.'
    ];

    if (!NEWSLETTER_ENABLED) {
        IDLE_HINTS = IDLE_HINTS.filter(function (h) { return h.indexOf('subscribe') === -1; });
    }

    var HACKER_LINES = [
        '[OK] Establishing secure connection...',
        '[OK] Connected to retroverse.studio:443',
        '> SELECT * FROM realities WHERE active=1',
        '  4 rows returned',
        '[OK] Decrypting payload: ████████████',
        '> ping multiverse.local',
        '  Reply from 10.0.0.1: time=2ms',
        '[WARN] Anomaly detected in sector 7G',
        '[OK] Reality engine v2.0 loaded',
        '> nmap -sV retroverse.studio',
        '  PORT    STATE  SERVICE',
        '  443/tcp open   https',
        '  8080/tcp open  games-api',
        '[OK] Compiling shader: pixel_nostalgia.glsl',
        '[OK] Loading universe: cyberpunk_dystopia',
        '> git log --oneline -3',
        '  a7a61b8 Cache-bust CSS',
        '  ca0239b Create CNAME',
        '  3bd1f64 Update Incident Zero link',
        '[WARN] Quantum fluctuation in timeline B',
        '[OK] Syncing save states across realities...',
        '> cat /etc/motd',
        '  Welcome to RetroVerse OS v2.0',
        '[OK] Ghost AI pathfinding initialized',
        '[OK] Loading MITRE ATT&CK framework...',
        '[WARN] Swipe detected in reality #42',
        '> df -h /dev/reality',
        '  Filesystem  Size  Used  Avail',
        '  /dev/rvs0   inf   42G   inf',
        '[OK] All systems nominal'
    ];

    var BOOT_TIPS = [
        'TIP: All RetroVerse games are open source!',
        'TIP: Try the Konami code in any mode...',
        'TIP: This site has 5 display modes. Hit the reboot button to randomise!',
        'TIP: In terminal mode, type "ascii" for ASCII art.',
        'TIP: SwipeVerse works offline as a PWA.',
        'TIP: Incident Zero has 171 unique cards.',
        'TIP: On the world map, the arrow keys walk the roads.',
        'TIP: The fog on the map lifts when you reach the Frontier.',
        'DID YOU KNOW: Glomph Maze was originally written in 1998.',
        'DID YOU KNOW: RetroVerse Studios is based in Perth, Australia.',
        'DID YOU KNOW: Stella\'s Evolution is inspired by the Atari 2600.',
        'FUN FACT: The terminal mode has a Doom-style HUD.',
        'FUN FACT: You are visitor #{visitor} to this reality.'
    ];

    var DOOM_FACES = {
        normal: ' >_< ',
        happy: ' ^_^ ',
        wow:   ' O_O ',
        cool:  ' B-) ',
        angry: ' >:( ',
        dead:  ' X_X '
    };

    // Storage can throw (blocked cookies/private mode) — never let it kill boot
    function storageGet(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }
    function storageSet(key, value) {
        try { localStorage.setItem(key, value); } catch (e) { /* session-only then */ }
    }

    // ═══ DOM REFS ═══
    var $ = function (sel) { return document.querySelector(sel); };

    // ═══ VISITOR COUNTER ═══
    function initVisitorCounter() {
        var count = parseInt(storageGet('rv_visits') || '0', 10) + 1;
        if (isNaN(count)) count = 1;
        storageSet('rv_visits', count.toString());
        state.visitorNumber = 41999 + count; // start from a fun number
        state.xp = parseInt(storageGet('rv_xp') || '0', 10) || 0;
    }

    // ═══ BOOT SEQUENCE ═══
    var FULL_BOOT_GAP_MS = 24 * 60 * 60 * 1000; // full boot at most once a day
    function boot(forceFull) {
        var bootEl = $('#boot-text');
        var fillEl = $('#boot-fill');
        // Terminal/BBS are keyboard-driven — on touch devices a reboot picks a touch-friendly reality
        var isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        var pool = isTouch ? ['map', 'forum'] : RANDOM_MODES;

        // First visit opens the world map; after that the site comes back in
        // the mode you last used. Only the reboot button rolls a random one.
        var remembered = storageGet('rv_mode');
        var how;
        var chosenMode;
        if (forceFull) {
            chosenMode = pool[Math.floor(Math.random() * pool.length)];
            how = 'random';
        } else if (MODES.indexOf(remembered) !== -1) {
            chosenMode = remembered;
            how = 'resume';
        } else {
            chosenMode = 'map';
            how = 'first';
        }

        // A #mode-x hash in the URL wins (#mode-retro is the old name of the map)
        var hash = window.location.hash.replace('#mode-', '');
        if (hash === 'retro') hash = 'map';
        if (MODES.indexOf(hash) !== -1) { chosenMode = hash; how = 'link'; }
        var HOW_LINE = {
            random: 'Initializing random reality...',
            resume: 'Restoring your last reality...',
            first: 'First visit. Unrolling the world map...',
            link: 'Following your link...'
        };

        // Random boot tip
        var tip = BOOT_TIPS[Math.floor(Math.random() * BOOT_TIPS.length)]
            .replace('{visitor}', state.visitorNumber);

        // Rare glitch (1 in 8 chance)
        var glitchLine = '';
        if (Math.random() < 0.125) {
            var glitches = [
                'ERROR: Reality buffer overflow... correcting...',
                'WARNING: Timeline divergence detected. Merging...',
                'ALERT: Visitor from parallel universe identified.',
                'NOTICE: Pixel degradation in sector 4. Repairing...',
                'WARNING: Ghost AI escaped containment. Recapturing...'
            ];
            glitchLine = glitches[Math.floor(Math.random() * glitches.length)];
        }

        var lastFullBoot = parseInt(storageGet('rv_last_full_boot') || '0', 10) || 0;
        var quickBoot = !forceFull && !REDUCED_MOTION && (Date.now() - lastFullBoot < FULL_BOOT_GAP_MS);

        var lines = [
            'RETROVERSE BIOS v1.0',
            'Copyright (C) 2026 RetroVerse Studios',
            '',
            'Checking memory.......... 640K OK',
            'Detecting peripherals:',
            '  Keyboard .............. OK',
            '  CRT Display ........... OK',
            '  Modem ................. 2400 baud',
            ''
        ];

        if (glitchLine) {
            lines.push(glitchLine);
            lines.push('');
        }

        lines = lines.concat([
            'Loading RETROVERSE.SYS...',
            '',
            'RetroVerse OS v2.0 loaded.',
            'Perth, Australia | Node 1 of 5',
            'Visitor #' + state.visitorNumber,
            '',
            tip,
            '',
            HOW_LINE[how],
            'Reality selected: ' + chosenMode.toUpperCase(),
            '',
            'Booting into ' + chosenMode.toUpperCase() + ' mode...'
        ]);

        var currentLine = 0;
        var text = '';
        var bootTimer = null;
        var finished = false;

        function finishBoot() {
            if (finished) return;
            finished = true;
            if (!quickBoot) storageSet('rv_last_full_boot', String(Date.now()));
            removeSkipListeners();
            fillEl.style.width = '100%';
            setTimeout(function () {
                $('#boot-screen').classList.add('done');
                setTimeout(function () {
                    // Keep the URL hash-free on a random boot so reloads stay random;
                    // only deliberate mode switches pin the reality in the URL
                    switchMode(chosenMode, hash === chosenMode);
                }, 500);
            }, 400);
        }

        function skipBoot() {
            clearTimeout(bootTimer);
            bootEl.textContent = lines.join('\n');
            finishBoot();
        }

        function removeSkipListeners() {
            document.removeEventListener('keydown', skipBoot);
            document.removeEventListener('pointerdown', skipBoot);
        }

        function nextLine() {
            if (finished) return;
            if (currentLine >= lines.length) {
                finishBoot();
                return;
            }

            text += lines[currentLine] + '\n';
            bootEl.textContent = text;
            fillEl.style.width = Math.round((currentLine / lines.length) * 100) + '%';
            currentLine++;

            var delay = 60;
            var prevLine = lines[currentLine - 1] || '';
            if (prevLine === '') delay = 30;
            if (prevLine.indexOf('...') !== -1) delay = 300;
            if (prevLine.indexOf('OK') !== -1) delay = 120;
            if (prevLine.indexOf('ERROR') !== -1 || prevLine.indexOf('WARNING') !== -1 || prevLine.indexOf('ALERT') !== -1) delay = 600;
            if (prevLine.indexOf('TIP') === 0 || prevLine.indexOf('DID') === 0 || prevLine.indexOf('FUN') === 0) delay = 800;
            if (REDUCED_MOTION) delay = 15;

            bootTimer = setTimeout(nextLine, delay);
        }

        if (quickBoot) {
            // Same-day return: three-line fast boot. The reboot button (⏻)
            // always replays the full sequence when you want the show.
            lines = [
                'RETROVERSE BIOS v1.0 — warm boot',
                'Visitor #' + state.visitorNumber + ' (welcome back)',
                'Reality selected: ' + chosenMode.toUpperCase()
            ];
            bootEl.textContent = lines.join('\n');
            bootTimer = setTimeout(finishBoot, REDUCED_MOTION ? 50 : 600);
            return;
        }

        document.addEventListener('keydown', skipBoot);
        document.addEventListener('pointerdown', skipBoot);
        bootTimer = setTimeout(nextLine, 500);
    }

    // ═══ REBOOT ═══
    function reboot() {
        // Clear any #mode-x hash so the reboot genuinely randomises
        if (window.history && history.replaceState) {
            history.replaceState(null, '', window.location.pathname + window.location.search);
        }

        // Reset boot screen
        var bootScreen = $('#boot-screen');
        bootScreen.classList.remove('done');
        $('#boot-text').textContent = '';
        $('#boot-fill').style.width = '0%';

        // Stop everything
        stopAnimations();
        state.mode = 'boot';
        document.documentElement.setAttribute('data-mode', 'boot');
        $('#mode-switcher').classList.remove('visible');

        // Run boot again — reboot always replays the full sequence
        setTimeout(function () { boot(true); }, 300);
    }

    // ═══ MODE SWITCHING ═══
    function switchMode(mode, updateHash) {
        stopAnimations();

        state.mode = mode;
        document.documentElement.setAttribute('data-mode', mode);
        storageSet('rv_mode', mode);

        // Reflect mode in the URL so the current reality is shareable
        if (updateHash !== false && window.history && history.replaceState) {
            history.replaceState(null, '', '#mode-' + mode);
        }

        // Load mode-specific stylesheet
        $('#mode-stylesheet').href = 'assets/css/' + mode + '.css';

        // Update mode switcher buttons
        document.querySelectorAll('.mode-btn[data-mode]').forEach(function (btn) {
            btn.classList.toggle('active', btn.dataset.mode === mode);
        });

        $('#mode-switcher').classList.add('visible');

        if (mode === 'terminal') initTerminal();
        if (mode === 'bbs') initBBS();
        if (mode === 'map') initMap();
        if (mode === 'plain') window.scrollTo(0, 0);
        if (mode === 'forum') initForum();

        setFace('cool');
        setTimeout(function () { setFace('normal'); }, 2000);
    }

    // ═══════════════════════════════════════
    // TERMINAL MODE
    // ═══════════════════════════════════════

    var termOutput = null;

    function initTerminal() {
        termOutput = $('#term-output');
        termOutput.innerHTML = '';

        $('#term-input-bar').style.display = 'flex';
        $('#doom-hud').style.display = 'flex';

        termPrint('+------------------------------------------+', 'accent');
        termPrint('|   RETROVERSE STUDIOS TERMINAL v2.0       |', 'accent');
        termPrint('|   Independent Game Studio | Perth, AU    |', 'accent');
        termPrint('+------------------------------------------+', 'accent');
        termPrint('');
        termPrint('Where Classic Pixels Meet Next-Gen Choices', 'secondary');
        termPrint('Visitor #' + state.visitorNumber, 'muted');
        termPrint('');
        termPrint('Type "help" for commands, or just explore.', 'muted');
        termPrint('All games are open source and free.', 'muted');
        termPrint('');

        var input = $('#term-input');
        input.value = '';
        setTimeout(function () { input.focus(); }, 100);

        input.onkeydown = handleTermKey;
        document.addEventListener('click', focusTermInput);

        if (REDUCED_MOTION) {
            $('#matrix-canvas').style.display = 'none'; // opt back in with the "matrix" command
        } else {
            startMatrix();
        }
        startHacker();
        startStats();
        startIdle();
        setFace('normal');
        updateHUD();
    }

    function focusTermInput(e) {
        if (state.mode !== 'terminal') return;
        if (window.getSelection && String(window.getSelection())) return; // let them copy
        if (e && e.target && e.target.closest && e.target.closest('button, a, input, select, textarea')) return;
        var input = $('#term-input');
        if (input) input.focus();
    }

    function handleTermKey(e) {
        var input = $('#term-input');
        if (e.key === 'Enter') {
            var cmd = input.value.trim();
            input.value = '';
            if (cmd) {
                state.commandHistory.push(cmd);
                state.historyIndex = state.commandHistory.length;
                processCommand(cmd);
                addXP(1);
            }
            resetIdle();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (state.historyIndex > 0) {
                state.historyIndex--;
                input.value = state.commandHistory[state.historyIndex];
            }
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (state.historyIndex < state.commandHistory.length - 1) {
                state.historyIndex++;
                input.value = state.commandHistory[state.historyIndex];
            } else {
                state.historyIndex = state.commandHistory.length;
                input.value = '';
            }
        } else if (e.key === 'Tab') {
            e.preventDefault();
            togglePanels();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            cycleMode();
        } else {
            resetIdle();
        }
        handleKonami(e);
    }

    function termPrint(text, color) {
        if (!termOutput) return;
        var line = document.createElement('div');
        line.className = 'term-line' + (color ? ' term-line--' + color : '');
        line.textContent = text;
        termOutput.appendChild(line);
        termOutput.scrollTop = termOutput.scrollHeight;
    }

    function processCommand(cmd) {
        termPrint('> ' + cmd, 'accent');
        var parts = cmd.toLowerCase().split(/\s+/);
        var action = parts[0];
        var arg = parts.slice(1).join(' ');

        switch (action) {
            case 'help': case '?':
                explore('help');
                termPrint('');
                termPrint('AVAILABLE COMMANDS:', 'accent');
                termPrint('  help          Show this help');
                termPrint('  games         List all games');
                termPrint('  play <1-4>    View game details');
                termPrint('  tools         List development tools');
                termPrint('  books         List books');
                termPrint('  about         About the studio');
                termPrint('  find <word>   Search games, tools, books and labs');
                if (NEWSLETTER_ENABLED) termPrint('  subscribe     Newsletter signup');
                termPrint('  open <1-9>    Open game/tool link');
                termPrint('  clear         Clear terminal');
                termPrint('  panels        Toggle side panels');
                termPrint('  matrix        Toggle matrix rain');
                termPrint('  ascii         Show ASCII art');
                termPrint('  mode <name>   Switch mode (map/terminal/bbs/forum/plain)');
                termPrint('  reboot        Reboot into random mode');
                termPrint('');
                termPrint('KEYBOARD:', 'muted');
                termPrint('  TAB           Toggle panels', 'muted');
                termPrint('  ESC           Cycle modes', 'muted');
                termPrint('  UP/DOWN       Command history', 'muted');
                break;

            case 'games': case 'ls':
                explore('games');
                termPrint('');
                termPrint('+--+----------------------+--------------------+', 'accent');
                termPrint('| #| TITLE                | STATUS             |', 'accent');
                termPrint('+--+----------------------+--------------------+', 'accent');
                GAMES.forEach(function (g, i) {
                    termPrint('| ' + (i+1) + '| ' + pad(g.name, 20) + ' | ' + pad(g.status, 18) + ' |');
                });
                termPrint('+--+----------------------+--------------------+', 'accent');
                termPrint('');
                termPrint('Type "play 1" through "play 4" for details.', 'muted');
                break;

            case 'play': case 'game': case 'info':
                var idx = parseInt(arg) - 1;
                if (idx >= 0 && idx < GAMES.length) {
                    var g = GAMES[idx];
                    explore('games');
                    termPrint('');
                    termPrint('--- ' + g.name.toUpperCase() + ' ---', 'accent');
                    termPrint('Status: ' + g.status, 'warn');
                    termPrint('');
                    termPrint(g.desc);
                    termPrint('');
                    termPrint('Platforms: ' + g.platforms, 'secondary');
                    if (g.features.length) {
                        termPrint('');
                        g.features.forEach(function (f) { termPrint('  > ' + f, 'muted'); });
                    }
                    if (g.url) {
                        termPrint('');
                        termPrint('Link: ' + g.url, 'accent');
                        termPrint('Type "open ' + (idx+1) + '" to visit.', 'muted');
                    }
                    setFace('happy');
                    setTimeout(function () { setFace('normal'); }, 3000);
                } else {
                    termPrint('Usage: play <1-4>', 'danger');
                    setFace('angry');
                    setTimeout(function () { setFace('normal'); }, 2000);
                }
                break;

            case 'tools':
                explore('tools');
                termPrint('');
                termPrint('═══ TOOLS & APPS ---', 'accent');
                termPrint('');
                TOOLS.forEach(function (t, i) {
                    termPrint((i+1) + '. ' + t.name, 'secondary');
                    termPrint('   ' + t.desc, 'muted');
                    termPrint('   Tech: ' + t.tech);
                    termPrint('   ' + t.url, 'accent');
                    termPrint('');
                });
                break;

            case 'books':
                explore('books');
                termPrint('');
                termPrint('═══ BOOKS ---', 'accent');
                termPrint('');
                BOOKS.forEach(function (bk, i) {
                    termPrint((GAMES.length + TOOLS.length + i + 1) + '. ' + bk.name + '  [' + bk.status + ']', 'secondary');
                    termPrint('   ' + bk.desc, 'muted');
                    termPrint('   ' + bk.url, 'accent');
                    termPrint('');
                });
                break;

            case 'about':
                explore('about');
                termPrint('');
                termPrint('═══ ABOUT RETROVERSE STUDIOS ---', 'accent');
                termPrint('');
                termPrint('Independent game studio, Perth, Australia.');
                termPrint('Retro-pixel aesthetics + cutting-edge AI.');
                termPrint('');
                termPrint('RETRO:', 'warn');
                termPrint('  Pixel art, CRT aesthetics, hardware-era');
                termPrint('  design constraints as creative fuel.');
                termPrint('');
                termPrint('VERSE:', 'warn');
                termPrint('  Multiple realities, branching narratives,');
                termPrint('  player-created worlds.');
                termPrint('');
                termPrint('All games open source. All games free.', 'accent');
                termPrint('GitHub: github.com/retroverse-studios', 'secondary');
                break;

            case 'subscribe': case 'newsletter':
                if (!NEWSLETTER_ENABLED) {
                    termPrint('');
                    termPrint('No newsletter just yet — maybe in a future reality.', 'muted');
                    termPrint('Follow along instead: github.com/retroverse-studios', 'secondary');
                    break;
                }
                explore('newsletter');
                termPrint('');
                termPrint('═══ NEWSLETTER ---', 'accent');
                termPrint('Dev updates, pixel art reveals, early access.');
                termPrint('No spam, just signal.');
                termPrint('');
                termPrint('Visit: retroverse.studio/#newsletter', 'secondary');
                termPrint('(Or type "mode plain" to use the form)', 'muted');
                break;

            case 'open':
                var oidx = parseInt(arg) - 1;
                var items = GAMES.concat(TOOLS, BOOKS);
                if (oidx >= 0 && oidx < items.length && items[oidx].url) {
                    termPrint('Opening ' + items[oidx].url + '...', 'accent');
                    window.open(items[oidx].url, '_blank');
                } else {
                    termPrint('Usage: open <number>', 'danger');
                }
                break;

            case 'clear': case 'cls':
                if (termOutput) termOutput.innerHTML = '';
                break;

            case 'panels':
                togglePanels();
                break;

            case 'matrix':
                var canvas = $('#matrix-canvas');
                if (canvas) {
                    var vis = canvas.style.display !== 'none';
                    if (vis) {
                        canvas.style.display = 'none';
                        stopMatrix();
                        termPrint('Matrix rain: OFF', 'muted');
                    } else {
                        canvas.style.display = 'block';
                        startMatrix();
                        termPrint('Matrix rain: ON', 'accent');
                    }
                }
                break;

            case 'ascii':
                explore('easter');
                addXP(10);
                termPrint('');
                termPrint('  ____      _             __     __                  ', 'accent');
                termPrint(' |  _ \\ ___| |_ _ __ ___  \\ \\   / /__ _ __ ___  ___ ', 'accent');
                termPrint(' | |_) / _ \\ __| \'__/ _ \\  \\ \\ / / _ \\ \'__/ __|/ _ \\', 'accent');
                termPrint(' |  _ <  __/ |_| | | (_) |  \\ V /  __/ |  \\__ \\  __/', 'accent');
                termPrint(' |_| \\_\\___|\\__|_|  \\___/    \\_/ \\___|_|  |___/\\___|', 'accent');
                termPrint('');
                termPrint('                  S T U D I O S', 'secondary');
                termPrint('        Where Classic Pixels Meet Next-Gen', 'muted');
                setFace('wow');
                setTimeout(function () { setFace('normal'); }, 4000);
                break;

            case 'find': case 'search':
                explore('find');
                if (!arg) { termPrint('Usage: find <word>   e.g. find wake', 'muted'); break; }
                var found = searchFor(arg);
                if (!found.length) { termPrint('Nothing found for "' + arg + '".', 'warn'); break; }
                termPrint('');
                found.forEach(function (r) {
                    termPrint('  ' + r.name + (r.isPlace ? '   [place on the map]' : '   [' + r.placeName + (r.status ? ', ' + r.status : '') + ']'), 'accent');
                    if (r.url && r.external) termPrint('    ' + r.url, 'muted');
                });
                termPrint('');
                break;

            case 'mode':
                if (arg === 'retro') arg = 'map';
                if (MODES.indexOf(arg) !== -1) {
                    termPrint('Switching to ' + arg.toUpperCase() + '...', 'warn');
                    setTimeout(function () { switchMode(arg); }, 500);
                } else {
                    termPrint('Modes: ' + MODES.join(', '), 'muted');
                }
                break;

            case 'reboot':
                termPrint('Rebooting...', 'warn');
                setTimeout(reboot, 500);
                break;

            case 'whoami':
                termPrint('visitor #' + state.visitorNumber + ' — Level ' + Math.floor(state.xp / 10) + ' RetroVerser', 'accent');
                break;

            case 'date':
                termPrint(new Date().toString(), 'muted');
                break;

            case 'uptime':
                var s = Math.floor((Date.now() - window._bootTime) / 1000);
                termPrint('Uptime: ' + Math.floor(s/60) + 'm ' + (s%60) + 's', 'muted');
                break;

            case 'visitors': case 'counter':
                termPrint('You are visitor #' + state.visitorNumber + ' to this reality.', 'accent');
                termPrint('Total visits from this browser: ' + (storageGet('rv_visits') || '1'), 'muted');
                break;

            case 'sudo':
                termPrint('Nice try. This incident will be reported.', 'danger');
                setFace('angry');
                setTimeout(function () { setFace('normal'); }, 3000);
                break;

            case 'exit': case 'quit': case 'logout':
                termPrint('There is no escape from the RetroVerse.', 'warn');
                setFace('wow');
                setTimeout(function () { setFace('normal'); }, 3000);
                break;

            case 'rm':
                if (arg.indexOf('-rf') !== -1) {
                    termPrint('NICE TRY. Reality preserved.', 'danger');
                    setFace('angry');
                    setTimeout(function () { setFace('normal'); }, 3000);
                } else {
                    termPrint(action + ': command not found.', 'danger');
                }
                break;

            case 'konami':
                triggerKonami();
                break;

            default:
                termPrint(action + ': command not found. Type "help".', 'danger');
                setFace('angry');
                setTimeout(function () { setFace('normal'); }, 1500);
        }

        termPrint('');
        updateHUD();
    }

    // ═══════════════════════════════════════
    // MATRIX RAIN
    // ═══════════════════════════════════════

    function startMatrix() {
        var canvas = $('#matrix-canvas');
        if (!canvas || canvas.style.display === 'none') return;

        stopMatrix(); // never stack intervals or resize listeners

        var ctx = canvas.getContext('2d');
        var chars = 'アイウエオカキクケコサシスセソタチツテト0123456789RETROVERSE';
        var fontSize = 10;
        var drops = [];

        function resize() {
            canvas.width = canvas.clientWidth;
            canvas.height = canvas.clientHeight;
            var columns = Math.floor(canvas.width / fontSize);
            while (drops.length < columns) drops.push(Math.random() * -100);
            drops.length = columns;
        }
        resize();

        function draw() {
            ctx.fillStyle = 'rgba(0,0,0,0.05)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#00ff99';
            ctx.font = fontSize + 'px monospace';
            for (var i = 0; i < drops.length; i++) {
                ctx.fillText(chars[Math.floor(Math.random() * chars.length)], i * fontSize, drops[i] * fontSize);
                if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) drops[i] = 0;
                drops[i]++;
            }
        }

        window.addEventListener('resize', resize);
        state.matrixResize = resize;
        state.matrixAnim = setInterval(draw, 50);
    }

    function stopMatrix() {
        if (state.matrixAnim) { clearInterval(state.matrixAnim); state.matrixAnim = null; }
        if (state.matrixResize) { window.removeEventListener('resize', state.matrixResize); state.matrixResize = null; }
    }

    // ═══════════════════════════════════════
    // HACKER FEED
    // ═══════════════════════════════════════

    function startHacker() {
        var el = $('#hacker-log');
        if (!el) return;
        var idx = 0;
        function add() {
            el.textContent += HACKER_LINES[idx % HACKER_LINES.length] + '\n';
            var lines = el.textContent.split('\n');
            if (lines.length > 8) el.textContent = lines.slice(-8).join('\n');
            idx++;
        }
        add();
        state.hackerAnim = setInterval(add, 2500);
    }

    // ═══════════════════════════════════════
    // STATS PANEL
    // ═══════════════════════════════════════

    function startStats() {
        var el = $('#stats-log');
        if (!el) return;
        function update() {
            var cpu = 40 + Math.floor(Math.random() * 50);
            var mem = 55 + Math.floor(Math.random() * 30);
            var net = 10 + Math.floor(Math.random() * 60);
            var disk = 87 + Math.floor(Math.random() * 8);
            var s = Math.floor((Date.now() - window._bootTime) / 1000);
            el.textContent =
                '+-- SYSTEM -----+\n|               |\n' +
                '| CPU:  ' + bar(cpu,6) + '  |\n|       ' + pad(cpu+'%',8) + '|\n|               |\n' +
                '| MEM:  ' + bar(mem,6) + '  |\n|       ' + pad(mem+'%',8) + '|\n|               |\n' +
                '| NET:  ' + bar(net,6) + '  |\n|       ' + pad(net+'%',8) + '|\n|               |\n' +
                '| DISK: ' + bar(disk,6) + '  |\n|       ' + pad(disk+'%',8) + '|\n|               |\n' +
                '+---------------+\n' +
                '| UP: ' + pad(pad2(Math.floor(s/60)) + ':' + pad2(s%60), 9) + ' |\n' +
                '| USERS: 1      |\n| MODE: TERM    |\n| NODE: Perth   |\n' +
                '+---------------+';
        }
        update();
        state.statsAnim = setInterval(update, 3000);
    }

    // ═══════════════════════════════════════
    // DOOM HUD
    // ═══════════════════════════════════════

    function setFace(mood) {
        var el = $('#hud-face-art');
        if (el) el.textContent = DOOM_FACES[mood] || DOOM_FACES.normal;
    }

    function addXP(n) { state.xp += n; storageSet('rv_xp', String(state.xp)); updateHUD(); }

    function explore(section) { state.explored.add(section); updateHUD(); }

    function updateHUD() {
        var xpEl = $('#hud-xp');
        var expEl = $('#hud-explored');
        var powEl = $('#hud-power');
        if (xpEl) xpEl.textContent = String(state.xp).padStart(3, '0');
        var explorable = NEWSLETTER_ENABLED ? 7 : 6; // help, games, tools, about, easter, konami (+newsletter)
        if (expEl) expEl.style.width = Math.min(100, Math.round((state.explored.size / explorable) * 100)) + '%';
        if (powEl) powEl.style.width = Math.min(100, 50 + state.xp * 2) + '%';
    }

    // ═══════════════════════════════════════
    // IDLE DETECTION
    // ═══════════════════════════════════════

    function startIdle() { resetIdle(); }

    function resetIdle() {
        clearTimeout(state.idleTimer);
        if (state.mode !== 'terminal') return;
        state.idleTimer = setTimeout(function hint() {
            if (state.mode !== 'terminal') return;
            termPrint(IDLE_HINTS[state.idleCount % IDLE_HINTS.length].replace('{visitor}', state.visitorNumber), 'system');
            state.idleCount++;
            state.idleTimer = setTimeout(hint, 12000);
        }, 10000);
    }

    function togglePanels() {
        state.panelsVisible = !state.panelsVisible;
        document.body.classList.toggle('panels-hidden', !state.panelsVisible);
        if (state.mode === 'terminal') termPrint('Panels: ' + (state.panelsVisible ? 'ON' : 'OFF'), 'muted');
    }

    function cycleMode() {
        switchMode(MODES[(MODES.indexOf(state.mode) + 1) % MODES.length]);
    }

    // ═══════════════════════════════════════
    // KONAMI CODE
    // ═══════════════════════════════════════

    var KONAMI = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];

    function handleKonami(e) {
        if (e.key === KONAMI[state.konamiProgress]) {
            state.konamiProgress++;
            if (state.konamiProgress === KONAMI.length) {
                state.konamiProgress = 0;
                triggerKonami();
            }
        } else {
            state.konamiProgress = 0;
        }
    }

    function triggerKonami() {
        addXP(30);
        explore('konami');
        if (state.mode === 'terminal') {
            termPrint('');
            termPrint('★ ★ ★  KONAMI CODE ACTIVATED  ★ ★ ★', 'warn');
            termPrint('');
            termPrint('+30 XP!  You found the secret!', 'accent');
            termPrint('');
            termPrint('   [UP] [UP] [DN] [DN]', 'warn');
            termPrint('   [LT] [RT] [LT] [RT] [B] [A]', 'warn');
            termPrint('');
        }
        setFace('wow');
        setTimeout(function () { setFace('happy'); }, 3000);
        setTimeout(function () { setFace('normal'); }, 6000);

        // Visual flash
        if (!REDUCED_MOTION) {
            document.body.style.transition = 'filter 0.2s';
            document.body.style.filter = 'brightness(2) hue-rotate(90deg)';
            setTimeout(function () {
                document.body.style.filter = '';
            }, 300);
        }
    }

    // ═══════════════════════════════════════
    // BBS MODE
    // ═══════════════════════════════════════

    var bbsOutput = null;
    var bbsPage = 'main';

    function initBBS() {
        bbsOutput = $('#bbs-output');
        bbsOutput.innerHTML = '';

        $('#bbs-input-bar').style.display = 'flex';

        bbsPage = 'main';
        showBBSPage('main');

        var input = $('#bbs-input');
        input.value = '';
        setTimeout(function () { input.focus(); }, 100);

        input.onkeydown = function (e) {
            if (e.key === 'Enter') {
                handleBBSInput(input.value.trim().toLowerCase());
                input.value = '';
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cycleMode();
            }
            handleKonami(e);
        };

        document.addEventListener('click', focusBBSInput);
    }

    function focusBBSInput() {
        if (state.mode === 'bbs') {
            var inp = $('#bbs-input');
            if (inp) inp.focus();
        }
    }

    function bbsPrint(text, cls) {
        if (!bbsOutput) return;
        var line = document.createElement('div');
        line.className = 'bbs-line' + (cls ? ' bbs-' + cls : '');
        line.textContent = text;
        bbsOutput.appendChild(line);
    }

    function bbsClear() { if (bbsOutput) bbsOutput.innerHTML = ''; }

    function showBBSPage(page) {
        bbsClear();
        bbsPage = page;

        switch (page) {
            case 'main':
                bbsPrint('', 'cyan');
                bbsPrint(' ###  #### ##### ###   ##', 'green');
                bbsPrint(' #  # #      #   #  # #  #', 'green');
                bbsPrint(' #  # #      #   #  # #  #', 'green');
                bbsPrint(' ###  ###    #   ###  #  #', 'green');
                bbsPrint(' # #  #      #   # #  #  #', 'green');
                bbsPrint(' #  # #      #   #  # #  #', 'green');
                bbsPrint(' #  # ####   #   #  #  ##', 'green');
                bbsPrint('', 'cyan');
                bbsPrint('      V E R S E   B B S', 'cyan');
                bbsPrint('', 'cyan');
                bbsPrint('========================================', 'cyan');
                bbsPrint('  SysOp: Michael  |  Perth, Australia', 'yellow');
                bbsPrint('  2400 baud       |  ANSI Graphics: ON', 'yellow');
                bbsPrint('  Node 1 of 4     |  Visitor #' + state.visitorNumber, 'yellow');
                bbsPrint('========================================', 'cyan');
                bbsPrint('');
                bbsPrint('--- MESSAGE OF THE DAY ---', 'yellow');
                bbsPrint('');
                bbsPrint('  Welcome to the RetroVerse BBS!');
                bbsPrint('  All games are open source and free.');
                bbsPrint('  New: ASTRON — the Swiss Ephemeris in your');
                bbsPrint('  browser. Real astronomy, honest tradition.');
                bbsPrint('  Press T to check it out.');
                bbsPrint('');
                bbsPrint('----------------------------------------', 'cyan');
                bbsPrint('');
                bbsPrint('  [G]  Game Catalog', 'white');
                bbsPrint('  [T]  Tools & Apps', 'white');
                bbsPrint('  [L]  Library (books)', 'white');
                bbsPrint('  [A]  About the SysOp', 'white');
                if (NEWSLETTER_ENABLED) bbsPrint('  [N]  Newsletter Signup', 'white');
                bbsPrint('  [M]  Switch Display Mode', 'white');
                bbsPrint('  [R]  Reboot System', 'white');
                bbsPrint('');
                bbsPrint('  Press a letter key to navigate.', 'gray');
                break;

            case 'games':
                bbsPrint('========================================', 'cyan');
                bbsPrint('         GAME CATALOG', 'cyan');
                bbsPrint('========================================', 'cyan');
                bbsPrint('');
                GAMES.forEach(function (g, i) {
                    bbsPrint('  [' + (i+1) + ']  ' + g.name, 'yellow');
                    bbsPrint('       Status: ' + g.status, 'gray');
                    bbsPrint('       ' + g.desc.substring(0, 70) + '...', 'white');
                    bbsPrint('       Platforms: ' + g.platforms, 'green');
                    if (g.url) bbsPrint('       URL: ' + g.url, 'cyan');
                    bbsPrint('');
                });
                bbsPrint('  [B]  Back to Main Menu', 'gray');
                break;

            case 'tools':
                bbsPrint('========================================', 'cyan');
                bbsPrint('         TOOLS & APPS', 'cyan');
                bbsPrint('========================================', 'cyan');
                bbsPrint('');
                TOOLS.forEach(function (t, i) {
                    bbsPrint('  [' + (i+1) + ']  ' + t.name, 'yellow');
                    bbsPrint('       ' + t.desc, 'white');
                    bbsPrint('       Tech: ' + t.tech, 'green');
                    bbsPrint('       URL: ' + t.url, 'cyan');
                    bbsPrint('');
                });
                bbsPrint('  [B]  Back to Main Menu', 'gray');
                break;

            case 'library':
                bbsPrint('========================================', 'cyan');
                bbsPrint('         LIBRARY', 'cyan');
                bbsPrint('========================================', 'cyan');
                bbsPrint('');
                BOOKS.forEach(function (bk, i) {
                    bbsPrint('  [' + (i+1) + ']  ' + bk.name, 'yellow');
                    bbsPrint('       Status: ' + bk.status, 'gray');
                    bbsPrint('       ' + bk.desc.substring(0, 70) + '...', 'white');
                    bbsPrint('       URL: ' + bk.url, 'cyan');
                    bbsPrint('');
                });
                bbsPrint('  [B]  Back to Main Menu', 'gray');
                break;

            case 'about':
                bbsPrint('========================================', 'cyan');
                bbsPrint('         ABOUT THE SYSOP', 'cyan');
                bbsPrint('========================================', 'cyan');
                bbsPrint('');
                bbsPrint('  RetroVerse Studios', 'yellow');
                bbsPrint('  Independent Game Studio', 'white');
                bbsPrint('  Perth, Australia', 'white');
                bbsPrint('');
                bbsPrint('  We fuse retro-pixel aesthetics with', 'white');
                bbsPrint('  cutting-edge decision algorithms.', 'white');
                bbsPrint('');
                bbsPrint('  RETRO: Pixel art, CRT aesthetics, and', 'green');
                bbsPrint('  hardware-era constraints as creative fuel.', 'green');
                bbsPrint('');
                bbsPrint('  VERSE: Multiple realities, branching', 'magenta');
                bbsPrint('  narratives, player-created worlds.', 'magenta');
                bbsPrint('');
                bbsPrint('  GitHub: github.com/retroverse-studios', 'cyan');
                bbsPrint('');
                bbsPrint('  [B]  Back to Main Menu', 'gray');
                break;

            case 'newsletter':
                bbsPrint('========================================', 'cyan');
                bbsPrint('         NEWSLETTER', 'cyan');
                bbsPrint('========================================', 'cyan');
                bbsPrint('');
                bbsPrint('  Dev updates, pixel art reveals, and', 'white');
                bbsPrint('  early-access opportunities.', 'white');
                bbsPrint('  No spam - just signal.', 'white');
                bbsPrint('');
                bbsPrint('  Visit retroverse.studio for the signup form.', 'yellow');
                bbsPrint('');
                bbsPrint('  [B]  Back to Main Menu', 'gray');
                break;

            case 'mode':
                bbsPrint('========================================', 'cyan');
                bbsPrint('         DISPLAY MODE', 'cyan');
                bbsPrint('========================================', 'cyan');
                bbsPrint('');
                bbsPrint('  [1]  Terminal Mode  (hacker aesthetic)', 'yellow');
                bbsPrint('  [2]  BBS Mode  (you are here)', 'yellow');
                bbsPrint('  [3]  Map Mode  (walk the world map)', 'yellow');
                bbsPrint('  [4]  Forum Mode  (message board)', 'yellow');
                bbsPrint('  [5]  Plain Mode  (a simple page)', 'yellow');
                bbsPrint('');
                bbsPrint('  [B]  Back to Main Menu', 'gray');
                break;
        }

        if (bbsOutput) bbsOutput.scrollTop = 0;
    }

    function handleBBSInput(val) {
        if (bbsPage === 'main') {
            switch (val) {
                case 'g': showBBSPage('games'); break;
                case 't': showBBSPage('tools'); break;
                case 'l': showBBSPage('library'); break;
                case 'a': showBBSPage('about'); break;
                case 'n':
                    if (NEWSLETTER_ENABLED) showBBSPage('newsletter');
                    else bbsPrint('  No newsletter on this node yet. Check back later!', 'yellow');
                    break;
                case 'm': showBBSPage('mode'); break;
                case 'r': reboot(); break;
                default: bbsPrint('  Unknown selection. Try G, T, L, A, ' + (NEWSLETTER_ENABLED ? 'N, ' : '') + 'M, or R.', 'red');
            }
        } else if (bbsPage === 'mode') {
            switch (val) {
                case '1': switchMode('terminal'); break;
                case '2': showBBSPage('main'); break;
                case '3': switchMode('map'); break;
                case '4': switchMode('forum'); break;
                case '5': switchMode('plain'); break;
                case 'b': showBBSPage('main'); break;
                default: bbsPrint('  Unknown selection.', 'red');
            }
        } else if (bbsPage === 'games') {
            var n = parseInt(val);
            if (n >= 1 && n <= GAMES.length && GAMES[n-1].url) window.open(GAMES[n-1].url, '_blank');
            else if (val === 'b') showBBSPage('main');
            else bbsPrint('  Unknown selection.', 'red');
        } else if (bbsPage === 'library') {
            var bn = parseInt(val);
            if (bn >= 1 && bn <= BOOKS.length && BOOKS[bn-1].url) window.open(BOOKS[bn-1].url, '_blank');
            else if (val === 'b') showBBSPage('main');
        } else if (bbsPage === 'tools') {
            var tn = parseInt(val);
            if (tn >= 1 && tn <= TOOLS.length && TOOLS[tn-1].url) window.open(TOOLS[tn-1].url, '_blank');
            else if (val === 'b') showBBSPage('main');
        } else {
            if (val === 'b') showBBSPage('main');
        }
    }

    // ═══════════════════════════════════════
    // MAP MODE (a world map to walk)
    // ═══════════════════════════════════════

    // Roads between places, as [from, to, bends in between]. Points are
    // percent of the painted map (assets/images/map/world.webp), so if the
    // picture changes, these and each place's data-x/data-y change with it.
    var MAP_ROADS = [
        ['harbour', 'workbench', [[33, 48]]],
        ['harbour', 'market', [[40, 70]]],
        ['workbench', 'row', [[44, 36]]],
        ['workbench', 'library', [[44, 24]]],
        ['row', 'library', []],
        ['row', 'stones', [[60, 42], [57, 50]]],
        ['market', 'stones', [[50, 66]]],
        ['market', 'isles', [[60, 80], [70, 77]]],
        ['library', 'coast', [[65, 18]]],
        ['coast', 'frontier', [[82, 18]]]
    ];
    var MAP_MS_PER_STEP = 28;   // walking speed: ms per 1% of map distance
    var SVG_NS = 'http://www.w3.org/2000/svg';
    var map = null;

    // A place with data-pick="4" shows four of its entries, chosen afresh on
    // each visit to the site. The rest stay in the page for the search, and
    // the place's own link leads to the full list.
    function pickEntries(el) {
        var n = parseInt(el.dataset.pick, 10);
        var items = Array.prototype.slice.call(el.querySelectorAll('li'));
        if (!n || items.length <= n) return;
        for (var i = items.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var t = items[i]; items[i] = items[j]; items[j] = t;
        }
        items.slice(n).forEach(function (li) { li.hidden = true; });
    }

    function buildMap() {
        map = { places: {}, order: [], adj: {}, line: {}, timers: [], walking: false };
        document.querySelectorAll('#map-view .place').forEach(function (el) {
            var p = {
                id: el.dataset.place,
                x: parseFloat(el.dataset.x),
                y: parseFloat(el.dataset.y),
                color: el.dataset.color,
                fogVersion: el.dataset.fog || '',
                name: el.querySelector('h3').textContent.trim(),
                el: el
            };
            el.style.setProperty('--place-color', p.color);
            pickEntries(el);
            map.places[p.id] = p;
            map.order.push(p.id);
            map.adj[p.id] = [];
        });

        var roadsEl = $('#mv-roads');
        MAP_ROADS.forEach(function (r) {
            var a = map.places[r[0]], b = map.places[r[1]];
            if (!a || !b) return;
            map.adj[a.id].push(b.id);
            map.adj[b.id].push(a.id);
            var pts = [[a.x, a.y]].concat(r[2], [[b.x, b.y]]);
            map.line[a.id + '>' + b.id] = pts;
            map.line[b.id + '>' + a.id] = pts.slice().reverse();
            var attr = pts.map(function (q) { return q.join(','); }).join(' ');
            ['road-under', 'road'].forEach(function (cls) {
                var pl = document.createElementNS(SVG_NS, 'polyline');
                pl.setAttribute('points', attr);
                pl.setAttribute('class', cls);
                pl.setAttribute('vector-effect', 'non-scaling-stroke');
                roadsEl.appendChild(pl);
            });
        });

        var flagsEl = $('#mv-flags');
        map.order.forEach(function (id) {
            var p = map.places[id];
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mv-flag';
            btn.style.left = p.x + '%';
            btn.style.top = p.y + '%';
            var label = document.createElement('span');
            label.className = 'label';
            btn.appendChild(label);
            var svg = document.createElementNS(SVG_NS, 'svg');
            svg.setAttribute('viewBox', '0 0 8 10');
            svg.setAttribute('shape-rendering', 'crispEdges');
            svg.setAttribute('aria-hidden', 'true');
            [[2, 0, 1, 10, '#2a1a10'], [3, 0, 4, 1, 'flag'], [3, 1, 5, 2, 'flag'], [3, 3, 4, 1, 'flag'], [1, 9, 3, 1, '#2a1a10']].forEach(function (r) {
                var rect = document.createElementNS(SVG_NS, 'rect');
                rect.setAttribute('x', r[0]); rect.setAttribute('y', r[1]);
                rect.setAttribute('width', r[2]); rect.setAttribute('height', r[3]);
                if (r[4] === 'flag') rect.setAttribute('class', 'flag-cloth');
                else rect.setAttribute('fill', r[4]);
                svg.appendChild(rect);
            });
            btn.appendChild(svg);
            btn.addEventListener('click', function () { walkTo(id); });
            flagsEl.appendChild(btn);
            p.flag = btn;
        });

        document.querySelectorAll('.mv-pad button').forEach(function (btn) {
            var d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[btn.dataset.dir];
            btn.addEventListener('click', function () { nudge(d[0], d[1]); });
        });

        // A scene or character picture that is missing just hides itself
        document.querySelectorAll('#map-view .place img').forEach(function (img) {
            function hide() { img.style.display = 'none'; }
            if (img.complete && img.naturalWidth === 0) hide();
            else img.addEventListener('error', hide);
        });

        // Links that leave the map for another mode (About, Plain mode)
        document.querySelectorAll('#map-view [data-goto-mode]').forEach(function (a) {
            a.addEventListener('click', function (e) {
                e.preventDefault();
                var target = a.getAttribute('href');
                switchMode(a.dataset.gotoMode);
                if (target && target.indexOf('#mode-') !== 0) {
                    var el = document.querySelector(target);
                    if (el) setTimeout(function () { el.scrollIntoView(); }, 50);
                }
            });
        });

        // Remember where the visitor has been, across visits
        var saved = {};
        try { saved = JSON.parse(storageGet('rv_map_visited') || '{}') || {}; } catch (e) { saved = {}; }
        map.visited = {};
        map.order.forEach(function (id) { if (saved[id]) map.visited[id] = true; });
        var at = storageGet('rv_map_at');
        map.at = map.places[at] ? at : 'harbour';
        map.visited[map.at] = true;
        $('#mv-total').textContent = String(map.order.length);
    }

    function initMap() {
        if (!map) buildMap();
        // Fog rolled back in over where they stood: start them at the harbour
        if (isFogged(map.places[map.at])) map.at = 'harbour';
        var here = map.places[map.at];
        placePlayer(here.x, here.y, 0);
        showPlace(map.at);
        document.addEventListener('keydown', handleMapKeys);
    }

    function placePlayer(x, y, ms) {
        var el = $('#mv-player');
        el.style.transitionDuration = ms + 'ms';
        el.style.left = x + '%';
        el.style.top = y + '%';
    }

    // A fogged place stays hidden until the visitor has cleared its current
    // fog version; bumping data-fog in index.html brings the fog back
    function isFogged(p) {
        if (!p.fogVersion) return false;
        var cleared = storageGet('rv_map_fog_' + p.id);
        // Visitors who reached it before fog versions existed count as cleared
        if (cleared === null && map.visited[p.id]) return false;
        return cleared !== p.fogVersion;
    }

    function showPlace(id) {
        map.order.forEach(function (pid) {
            var p = map.places[pid];
            var fogged = isFogged(p);
            p.el.hidden = pid !== id;
            p.flag.classList.toggle('here', pid === id && !map.walking);
            p.flag.classList.toggle('visited', !!map.visited[pid]);
            p.flag.querySelector('.label').textContent = fogged ? '???' : p.name;
            p.flag.setAttribute('aria-label', 'Walk to ' + (fogged ? 'an unexplored place' : p.name));
            p.flag.querySelector('svg').style.fill = fogged ? '#9a9ab8' : p.color;
        });
        $('#mv-fog').classList.toggle('lifted', !map.order.some(function (pid) { return isFogged(map.places[pid]); }));
        $('#mv-visited').textContent = String(Object.keys(map.visited).length);
    }

    function mapRoute(from, to) {
        var prev = {}; prev[from] = null;
        var queue = [from];
        while (queue.length) {
            var n = queue.shift();
            if (n === to) break;
            map.adj[n].forEach(function (m) {
                if (!(m in prev)) { prev[m] = n; queue.push(m); }
            });
        }
        if (!(to in prev)) return [];
        var path = [];
        for (var k = to; k; k = prev[k]) path.unshift(k);
        return path;
    }

    function walkTo(id) {
        if (!map || map.walking || id === map.at || !map.places[id]) return;
        var ids = mapRoute(map.at, id);
        if (ids.length < 2) return;
        var pts = [];
        for (var i = 1; i < ids.length; i++) {
            pts = pts.concat(map.line[ids[i - 1] + '>' + ids[i]].slice(1));
        }
        map.walking = true;
        showPlace(map.at);

        var t = 0;
        var from = map.places[map.at];
        var x = from.x, y = from.y;
        if (!REDUCED_MOTION) {
            pts.forEach(function (q) {
                var dur = Math.max(80, Math.round(Math.hypot(q[0] - x, q[1] - y) * MAP_MS_PER_STEP));
                map.timers.push(setTimeout(function () { placePlayer(q[0], q[1], dur); }, t));
                t += dur; x = q[0]; y = q[1];
            });
        } else {
            placePlayer(map.places[id].x, map.places[id].y, 0);
        }
        map.timers.push(setTimeout(function () {
            map.walking = false;
            map.at = id;
            map.visited[id] = true;
            storageSet('rv_map_at', id);
            storageSet('rv_map_visited', JSON.stringify(map.visited));
            if (map.places[id].fogVersion) storageSet('rv_map_fog_' + id, map.places[id].fogVersion);
            if (!state.explored.has('map-' + id)) { state.explored.add('map-' + id); addXP(5); }
            showPlace(id);
            if (map.pendingFind) { highlightEntry(map.pendingFind); map.pendingFind = null; }
        }, t + 30));
    }

    // Walk to a place and light up one of its entries (used by search)
    function mapFind(id, entryEl) {
        if (!map || !map.places[id]) return;
        if (map.walking) return;
        if (id === map.at) { showPlace(id); highlightEntry(entryEl); return; }
        map.pendingFind = entryEl;
        walkTo(id);
    }

    function highlightEntry(el) {
        if (!el) return;
        el.hidden = false;      // the search may ask for an entry not picked this time
        el.classList.remove('found');
        void el.offsetWidth; // restart the flash if it is already lit
        el.classList.add('found');
        var link = el.querySelector('a');
        if (link) link.focus({ preventScroll: true });
        el.scrollIntoView({ block: 'nearest', behavior: REDUCED_MOTION ? 'auto' : 'smooth' });
        setTimeout(function () { el.classList.remove('found'); }, 2600);
    }

    // Walk to the neighbour that lies most nearly in the pressed direction
    function nudge(dx, dy) {
        if (!map) return;
        var cur = map.places[map.at];
        var best = null, bestScore = 0.35;
        map.adj[cur.id].forEach(function (id) {
            var n = map.places[id];
            var vx = n.x - cur.x, vy = n.y - cur.y;
            var len = Math.hypot(vx, vy) || 1;
            var score = (vx * dx + vy * dy) / len;
            if (score > bestScore) { bestScore = score; best = id; }
        });
        if (best) walkTo(best);
    }

    function handleMapKeys(e) {
        if (state.mode !== 'map') return;
        if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; // typing in search
        var dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
        if (dir) {
            e.preventDefault();
            nudge(dir[0], dir[1]);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            cycleMode();
        }
        handleKonami(e);
    }

    function stopMap() {
        if (!map) return;
        map.timers.forEach(clearTimeout);
        map.timers = [];
        if (map.walking) {
            // Interrupted mid-road: finish the trip instantly
            map.walking = false;
            var dest = map.places[map.at];
            placePlayer(dest.x, dest.y, 0);
        }
        document.removeEventListener('keydown', handleMapKeys);
    }

    // ═══════════════════════════════════════
    // SEARCH (map and plain modes, plus "find" in the terminal)
    // ═══════════════════════════════════════

    // One index for everything, read from the map's place list, which names
    // every game, tool, book and lab on the site.
    var searchIndex = null;

    function buildSearchIndex() {
        if (searchIndex) return searchIndex;
        searchIndex = [];
        function text(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
        document.querySelectorAll('#map-view .place').forEach(function (art) {
            var placeId = art.dataset.place;
            var placeName = text(art.querySelector('h3'));
            var kind = text(art.querySelector('.place-kind'));
            searchIndex.push({ name: placeName, line: kind, place: placeId, placeName: placeName, isPlace: true,
                hay: (placeName + ' ' + kind).toLowerCase() });
            art.querySelectorAll('li').forEach(function (li) {
                var a = li.querySelector('a');
                var item = {
                    name: text(li.querySelector('b')),
                    line: text(li.querySelector('span')),
                    status: text(li.querySelector('.pill')),
                    place: placeId,
                    placeName: placeName,
                    url: a.getAttribute('href'),
                    external: a.target === '_blank',
                    gotoMode: a.dataset.gotoMode || '',
                    el: li
                };
                item.hay = (item.name + ' ' + item.line + ' ' + placeName + ' ' + kind).toLowerCase();
                searchIndex.push(item);
            });
        });
        return searchIndex;
    }

    function searchFor(q) {
        var query = q.toLowerCase().trim();
        if (!query) return [];
        var words = query.split(/\s+/);
        return buildSearchIndex().filter(function (it) {
            return words.every(function (w) { return it.hay.indexOf(w) !== -1; });
        }).map(function (it) {
            var n = it.name.toLowerCase();
            var score = n.indexOf(query) === 0 ? 0 : n.indexOf(query) !== -1 ? 1 : it.isPlace ? 2 : 3;
            return { it: it, score: score };
        }).sort(function (a, b) {
            return a.score - b.score || a.it.name.localeCompare(b.it.name);
        }).slice(0, 8).map(function (r) { return r.it; });
    }

    function initSearch() {
        document.querySelectorAll('form[data-search]').forEach(function (form) {
            var input = form.querySelector('input');
            var list = form.querySelector('.search-results');
            var results = [];
            var active = -1;

            function close() {
                list.hidden = true;
                input.setAttribute('aria-expanded', 'false');
                input.removeAttribute('aria-activedescendant');
                active = -1;
            }

            function setActive(i) {
                var opts = list.querySelectorAll('[role="option"]');
                if (!opts.length) return;
                active = (i + opts.length) % opts.length;
                opts.forEach(function (o, k) { o.setAttribute('aria-selected', k === active ? 'true' : 'false'); });
                input.setAttribute('aria-activedescendant', opts[active].id);
                opts[active].scrollIntoView({ block: 'nearest' });
            }

            function render() {
                results = searchFor(input.value);
                list.innerHTML = '';
                active = -1;
                if (!input.value.trim()) { close(); return; }
                if (!results.length) {
                    var none = document.createElement('li');
                    none.className = 'search-none';
                    none.textContent = 'Nothing found. Try another word.';
                    list.appendChild(none);
                }
                results.forEach(function (r, i) {
                    var li = document.createElement('li');
                    li.id = input.id + '-opt-' + i;
                    li.setAttribute('role', 'option');
                    li.setAttribute('aria-selected', 'false');
                    var name = document.createElement('b');
                    name.textContent = r.name;
                    var where = document.createElement('span');
                    where.textContent = r.isPlace ? 'Place on the map' : r.placeName + (r.status ? ' · ' + r.status : '');
                    li.appendChild(name);
                    li.appendChild(where);
                    // mousedown, so the pick lands before the input loses focus
                    li.addEventListener('mousedown', function (e) { e.preventDefault(); pick(i); });
                    list.appendChild(li);
                });
                list.hidden = false;
                input.setAttribute('aria-expanded', 'true');
            }

            function pick(i) {
                var r = results[i];
                if (!r) return;
                input.value = '';
                close();
                input.blur();
                openSearchResult(r);
            }

            input.addEventListener('input', render);
            input.addEventListener('focus', function () { if (input.value.trim()) render(); });
            input.addEventListener('blur', function () { setTimeout(close, 150); });
            input.addEventListener('keydown', function (e) {
                if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) render(); setActive(active + 1); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
                else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); input.value = ''; close(); input.blur(); }
            });
            form.addEventListener('submit', function (e) {
                e.preventDefault();
                if (results.length) pick(active >= 0 ? active : 0);
            });
        });

        // "/" jumps to the search box, as on most sites
        document.addEventListener('keydown', function (e) {
            if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
            var t = e.target;
            if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
            var box = state.mode === 'map' ? $('#mv-q') : state.mode === 'plain' ? $('#plain-q') : null;
            if (box) { e.preventDefault(); box.focus(); }
        });
    }

    function openSearchResult(r) {
        // On the map, walk there: the place's character greets you and the entry lights up
        if (state.mode === 'map' && map) {
            mapFind(r.place, r.el || null);
            return;
        }
        if (r.isPlace) { switchMode('map'); mapFind(r.place, null); return; }
        if (r.gotoMode) { switchMode(r.gotoMode); return; }
        if (r.external) window.open(r.url, '_blank', 'noopener');
        else window.location.href = r.url;
    }

    // ═══════════════════════════════════════
    // FORUM MODE
    // ═══════════════════════════════════════

    var FORUM_USERS = [
        { name: 'SysOp',       role: 'Admin',     posts: 847, avatar: '[>>]', color: '#00ff99' },
        { name: 'RetroFan42',  role: 'Regular',   posts: 312, avatar: '(^^)', color: '#ccccff' },
        { name: 'PixelDave',   role: 'Regular',   posts: 189, avatar: '{**}', color: '#ccccff' },
        { name: 'GhostAI_99',  role: 'Moderator', posts: 523, avatar: '[@@]', color: '#cc44cc' },
        { name: 'NeonRunner',  role: 'Regular',   posts: 95,  avatar: '(<>)', color: '#ccccff' },
        { name: 'ByteMe',      role: 'Regular',   posts: 41,  avatar: '(!!)', color: '#ccccff' },
        { name: 'ArcadePunk',  role: 'Regular',   posts: 267, avatar: '[##]', color: '#ccccff' },
        { name: 'CRTjunkie',   role: 'Regular',   posts: 158, avatar: '{~~}', color: '#ccccff' }
    ];

    var FORUM_REPLIES = {
        'swipeverse': [
            { user: 1, text: 'The AI storylines are genuinely surprising. Every playthrough feels different.', date: 'Mar 15, 2026' },
            { user: 2, text: 'Works great offline on my commute. The PWA support is solid.', date: 'Mar 16, 2026' },
            { user: 3, text: 'Anyone tried creating a custom universe yet? The editor is deep.', date: 'Mar 17, 2026' },
            { user: 4, text: 'Cyberpunk dystopia is my favourite reality so far. The moral dilemmas are intense.', date: 'Mar 18, 2026' },
            { user: 5, text: 'Installed it as a PWA on my phone, runs smooth. Swipe controls feel natural.', date: 'Mar 19, 2026' }
        ],
        'stellas-evolution': [
            { user: 6, text: 'As an Atari collector, I cannot wait for this. The concept is brilliant.', date: 'Mar 12, 2026' },
            { user: 3, text: 'Thomas Was Alone meets hardware history? Take my money.', date: 'Mar 14, 2026' },
            { user: 7, text: 'Will there be actual 2600 ROMs to play at each arc?', date: 'Mar 16, 2026' }
        ],
        'glomph-maze': [
            { user: 7, text: 'Installed via pip, works perfectly in my terminal. Ghost AI is legit smart.', date: 'Mar 10, 2026' },
            { user: 1, text: 'Just added three new community mazes! Check the GitHub for layouts.', date: 'Mar 11, 2026' },
            { user: 4, text: 'The curses rendering is surprisingly smooth. Nostalgic feels.', date: 'Mar 13, 2026' },
            { user: 2, text: 'Can confirm it works great over SSH too. Perfect for my home server.', date: 'Mar 15, 2026' }
        ],
        'incident-zero': [
            { user: 3, text: 'Played this at a meetup with 5 people. The attacker role is incredibly fun.', date: 'Mar 08, 2026' },
            { user: 6, text: '171 cards is impressive. How long is a typical session?', date: 'Mar 09, 2026' },
            { user: 0, text: 'Typical game runs 45-90 min depending on the module. The MITRE mapping adds real educational value.', date: 'Mar 09, 2026' },
            { user: 5, text: 'Printed the tabletop version at work. Security team loved it for training.', date: 'Mar 14, 2026' }
        ],
        'karaoke-stage': [
            { user: 2, text: 'Finally a karaoke app that handles CDG properly. Bulk import saved me hours.', date: 'Mar 06, 2026' },
            { user: 7, text: 'The theming options are fun. Made a neon 80s theme for a party.', date: 'Mar 12, 2026' }
        ],
        'visual-cataloguer': [
            { user: 4, text: 'Used this for my retro game collection. AI identification is surprisingly accurate.', date: 'Mar 05, 2026' },
            { user: 1, text: 'QR divider system is genius. Scanned 200 books in an afternoon.', date: 'Mar 08, 2026' },
            { user: 6, text: 'Docker setup was painless. Any plans for a web UI?', date: 'Mar 11, 2026' }
        ],
        'virtual-lanes': [
            { user: 5, text: 'Been journalling my league nights for a month. The simulated rivals are weirdly motivating.', date: 'Jun 21, 2026' },
            { user: 2, text: 'Installed as a PWA, works perfectly offline at the alley. No signal, no problem.', date: 'Jun 28, 2026' }
        ],
        'numeron': [
            { user: 7, text: 'A numerology app that opens by telling you numerology has no predictive validity? Respect. The three-lens readings are a nice touch.', date: 'Jul 02, 2026' },
            { user: 3, text: 'Ran my name through all five systems and got five different numbers. Which is kind of the point, I guess. Decode mode is addictive.', date: 'Jul 04, 2026' }
        ],
        'astron': [
            { user: 4, text: 'The whole Swiss Ephemeris running client-side in WASM. My birth data never leaves the browser. This is how astrology software should be built.', date: 'Jul 12, 2026' },
            { user: 1, text: 'Tropical and sidereal side by side with the ayanamsa labelled, retrogrades flagged, applying vs separating aspects. The synastry bouquet is a lovely touch — thorns and all.', date: 'Jul 13, 2026' }
        ]
    };

    var forumOutput = null;

    function initForum() {
        forumOutput = $('#forum-output');
        forumOutput.innerHTML = '';

        // Hide other mode chrome
        $('#term-input-bar').style.display = 'none';
        $('#bbs-input-bar').style.display = 'none';
        $('#doom-hud').style.display = 'none';

        renderForum();
    }

    function renderForum() {
        var html = '';

        // Header
        html += '<div class="forum-header">';
        html += '  <div class="forum-header-left">';
        html += '    <h1>RetroVerse Forums</h1>';
        html += '    <p>Where pixels meet discussion  |  Est. 2026  |  Perth, AU</p>';
        html += '  </div>';
        html += '  <div class="forum-header-right">';
        html += '    Welcome, <span>visitor</span><br>';
        html += '    Users online: <span>1</span><br>';
        html += '    Visitor #<span>' + state.visitorNumber + '</span>';
        html += '  </div>';
        html += '</div>';

        // Nav bar
        html += '<div class="forum-nav">';
        html += '  <a class="active">Board Index</a>';
        html += '  <a href="https://github.com/retroverse-studios" target="_blank" rel="noopener">GitHub</a>';
        html += '</div>';

        // Games category
        html += renderCategory('Games', GAMES.map(function (g, i) {
            var replies = FORUM_REPLIES[g.id] || [];
            var lastReply = replies.length > 0 ? replies[replies.length - 1] : null;
            var lastUser = lastReply ? FORUM_USERS[lastReply.user] : FORUM_USERS[0];
            return {
                id: g.id,
                title: g.name,
                sticky: i === 0,
                author: 'SysOp',
                preview: g.desc.substring(0, 60) + '...',
                replies: replies.length,
                views: 200 + Math.floor(Math.random() * 800),
                lastAuthor: lastUser.name,
                lastDate: lastReply ? lastReply.date : 'Mar 2026',
                game: g,
                replyData: replies
            };
        }));

        // Tools category
        html += renderCategory('Tools & Apps', TOOLS.map(function (t) {
            var replies = FORUM_REPLIES[t.id] || [];
            var lastReply = replies.length > 0 ? replies[replies.length - 1] : null;
            var lastUser = lastReply ? FORUM_USERS[lastReply.user] : FORUM_USERS[0];
            return {
                id: t.id,
                title: t.name,
                sticky: false,
                author: 'SysOp',
                preview: t.desc.substring(0, 60) + '...',
                replies: replies.length,
                views: 100 + Math.floor(Math.random() * 400),
                lastAuthor: lastUser.name,
                lastDate: lastReply ? lastReply.date : 'Mar 2026',
                tool: t,
                replyData: replies
            };
        }));

        // Books category
        html += renderCategory('Books', BOOKS.map(function (bk) {
            return {
                id: bk.id,
                title: bk.name,
                sticky: false,
                author: 'SysOp',
                preview: bk.desc.substring(0, 60) + '...',
                replies: 0,
                views: 50 + Math.floor(Math.random() * 200),
                lastAuthor: 'SysOp',
                lastDate: 'Dec 2026',
                book: bk,
                replyData: []
            };
        }));

        // About (as a sticky meta thread)
        var metaThreads = [{
            id: 'about',
            title: 'About RetroVerse Studios',
            sticky: true,
            author: 'SysOp',
            preview: 'Independent game studio from Perth, Australia...',
            replies: 0,
            views: state.visitorNumber - 41999,
            lastAuthor: 'SysOp',
            lastDate: 'Mar 2026',
            aboutThread: true,
            replyData: []
        }];
        if (NEWSLETTER_ENABLED) {
            metaThreads.push({
                id: 'newsletter',
                title: 'Subscribe to Updates',
                sticky: true,
                author: 'SysOp',
                preview: 'Dev updates, pixel art reveals, and early access...',
                replies: 0,
                views: Math.floor((state.visitorNumber - 41999) * 0.4),
                lastAuthor: 'SysOp',
                lastDate: 'Mar 2026',
                newsletterThread: true,
                replyData: []
            });
        }
        html += renderCategory('Meta', metaThreads);

        // Board stats
        var totalReplies = 0;
        Object.keys(FORUM_REPLIES).forEach(function (k) { totalReplies += FORUM_REPLIES[k].length; });
        html += '<div class="forum-stats">';
        html += '  <strong>' + (GAMES.length + TOOLS.length + BOOKS.length + metaThreads.length) + '</strong> threads | ';
        html += '  <strong>' + totalReplies + '</strong> replies | ';
        html += '  <strong>1</strong> user online | ';
        html += '  Newest member: <strong>visitor</strong><br>';
        html += '  All games are open source and free. ';
        html += '  Board powered by RetroVerse OS v2.0';
        html += '</div>';

        forumOutput.innerHTML = html;

        // Wire up thread clicks
        forumOutput.querySelectorAll('.forum-thread').forEach(function (el) {
            el.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
            });
            el.addEventListener('click', function () {
                var threadId = el.dataset.threadId;
                var body = forumOutput.querySelector('.forum-thread-body[data-thread-id="' + threadId + '"]');
                if (body) {
                    var isVisible = body.classList.contains('visible');
                    // Collapse all
                    forumOutput.querySelectorAll('.forum-thread-body').forEach(function (b) { b.classList.remove('visible'); });
                    forumOutput.querySelectorAll('.forum-thread').forEach(function (t) { t.classList.remove('expanded'); t.setAttribute('aria-expanded', 'false'); });
                    // Toggle this one
                    if (!isVisible) {
                        body.classList.add('visible');
                        el.classList.add('expanded');
                        el.setAttribute('aria-expanded', 'true');
                        setTimeout(function () { body.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 100);
                    }
                }
            });
        });
    }

    function renderCategory(title, threads) {
        var html = '<div class="forum-category">';
        html += '<div class="forum-cat-header">';
        html += '  <span class="forum-cat-title">' + title + '</span>';
        html += '  <span class="forum-cat-col">Replies</span>';
        html += '  <span class="forum-cat-col">Views</span>';
        html += '  <span class="forum-cat-col">Last Post</span>';
        html += '</div>';

        threads.forEach(function (t) {
            // Thread row
            html += '<div class="forum-thread' + (t.sticky ? ' forum-sticky' : '') + '" data-thread-id="' + t.id + '" tabindex="0" role="button" aria-expanded="false">';
            html += '  <div class="forum-thread-info">';
            html += '    <div class="forum-thread-title">';
            html += '      <span class="thread-icon">' + (t.sticky ? '[*]' : '[ ]') + '</span>';
            html += '      ' + esc(t.title);
            html += '    </div>';
            html += '    <div class="forum-thread-meta">by <span class="author">' + esc(t.author) + '</span> - "' + esc(t.preview) + '"</div>';
            html += '  </div>';
            html += '  <div class="forum-stat">' + t.replies + '</div>';
            html += '  <div class="forum-stat">' + t.views + '</div>';
            html += '  <div class="forum-last-post">';
            html += '    <span class="last-author">' + esc(t.lastAuthor) + '</span><br>';
            html += '    ' + esc(t.lastDate);
            html += '  </div>';
            html += '</div>';

            // Thread body (hidden until clicked)
            html += '<div class="forum-thread-body" data-thread-id="' + t.id + '">';
            html += renderOP(t);
            t.replyData.forEach(function (reply) {
                html += renderReply(reply);
            });
            html += '</div>';
        });

        html += '</div>';
        return html;
    }

    function renderOP(thread) {
        var sysop = FORUM_USERS[0];
        var html = '<div class="forum-post">';
        html += '  <div class="forum-post-author">';
        html += '    <div class="forum-post-avatar" style="color:' + sysop.color + '">' + sysop.avatar + '</div>';
        html += '    <div class="forum-post-name" style="color:' + sysop.color + '">' + sysop.name + '</div>';
        html += '    <div class="forum-post-role">' + sysop.role + '</div>';
        html += '    <div class="forum-post-count">Posts: ' + sysop.posts + '</div>';
        html += '  </div>';
        html += '  <div class="forum-post-content">';
        html += '    <div class="forum-post-date">Posted: Mar 2026</div>';

        if (thread.game) {
            var g = thread.game;
            html += '    <div class="forum-post-text">' + esc(g.desc) + '</div>';
            if (g.features.length) {
                html += '    <div class="forum-post-text highlight">';
                g.features.forEach(function (f) { html += '> ' + esc(f) + '<br>'; });
                html += '    </div>';
            }
            html += '    <div class="forum-post-tags">';
            g.platforms.split(', ').forEach(function (p) {
                html += '<span class="forum-post-tag">' + esc(p) + '</span>';
            });
            html += '    </div>';
            if (g.url) {
                html += '    <a href="' + g.url + '" class="forum-post-link" target="_blank" rel="noopener">' + esc(g.cta) + '</a>';
            }
        } else if (thread.tool) {
            var tool = thread.tool;
            html += '    <div class="forum-post-text">' + esc(tool.desc) + '</div>';
            html += '    <div class="forum-post-text">Tech: <span class="highlight">' + esc(tool.tech) + '</span></div>';
            if (tool.url) {
                html += '    <a href="' + tool.url + '" class="forum-post-link" target="_blank" rel="noopener">' + esc(tool.cta) + '</a>';
            }
        } else if (thread.book) {
            var bk = thread.book;
            html += '    <div class="forum-post-text">' + esc(bk.desc) + '</div>';
            if (bk.features.length) {
                html += '    <div class="forum-post-text highlight">';
                bk.features.forEach(function (f) { html += '> ' + esc(f) + '<br>'; });
                html += '    </div>';
            }
            if (bk.url) {
                html += '    <a href="' + bk.url + '" class="forum-post-link" target="_blank" rel="noopener">' + esc(bk.cta) + '</a>';
            }
        } else if (thread.aboutThread) {
            html += '    <div class="forum-post-text">RetroVerse Studios is an independent game studio based in Perth, Australia. We fuse retro-pixel aesthetics with cutting-edge decision algorithms.</div>';
            html += '    <div class="forum-post-text"><span class="highlight">RETRO:</span> Pixel art, CRT aesthetics, and hardware-era design constraints as creative fuel.</div>';
            html += '    <div class="forum-post-text"><span class="highlight">VERSE:</span> Multiple realities, branching narratives, and player-created worlds.</div>';
            html += '    <div class="forum-post-text">All games are open source and free.</div>';
        } else if (thread.newsletterThread) {
            html += '    <div class="forum-post-text">Dev updates, pixel art reveals, and early-access opportunities. No spam - just signal.</div>';
            html += '    <div class="forum-post-text">Visit <span class="highlight">retroverse.studio</span> in plain mode to use the signup form.</div>';
        }

        html += '  </div>';
        html += '</div>';
        return html;
    }

    function renderReply(reply) {
        var user = FORUM_USERS[reply.user];
        var html = '<div class="forum-post forum-post--reply">';
        html += '  <div class="forum-post-author">';
        html += '    <div class="forum-post-avatar" style="color:' + user.color + '">' + user.avatar + '</div>';
        html += '    <div class="forum-post-name" style="color:' + user.color + '">' + user.name + '</div>';
        html += '    <div class="forum-post-role">' + user.role + '</div>';
        html += '    <div class="forum-post-count">Posts: ' + user.posts + '</div>';
        html += '  </div>';
        html += '  <div class="forum-post-content">';
        html += '    <div class="forum-post-date">' + esc(reply.date) + '</div>';
        html += '    <div class="forum-post-text">' + esc(reply.text) + '</div>';
        html += '  </div>';
        html += '</div>';
        return html;
    }

    function esc(str) {
        var d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    }

    // ═══════════════════════════════════════
    // CLEANUP
    // ═══════════════════════════════════════

    function stopAnimations() {
        stopMatrix();
        if (state.hackerAnim) { clearInterval(state.hackerAnim); state.hackerAnim = null; }
        if (state.statsAnim) { clearInterval(state.statsAnim); state.statsAnim = null; }
        clearTimeout(state.idleTimer);
        stopMap();

        // Hide all mode chrome
        ['#term-input-bar', '#bbs-input-bar', '#doom-hud'].forEach(function (sel) {
            var el = $(sel);
            if (el) el.style.display = 'none';
        });

        // Reset panel displays to CSS default
        ['#matrix-canvas', '#hacker-feed', '#stats-panel'].forEach(function (sel) {
            var el = $(sel);
            if (el) el.style.display = '';
        });

        // Remove event listeners
        document.removeEventListener('click', focusTermInput);
        document.removeEventListener('click', focusBBSInput);
    }

    // ═══════════════════════════════════════
    // HELPERS
    // ═══════════════════════════════════════

    function pad(str, len) {
        str = String(str);
        while (str.length < len) str += ' ';
        return str.substring(0, len);
    }

    function pad2(n) { return n < 10 ? '0' + n : '' + n; }

    function bar(pct, w) {
        var f = Math.round((pct / 100) * w);
        return '#'.repeat(f) + '.'.repeat(w - f);
    }

    // ═══════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════

    function initModeSwitcher() {
        document.querySelectorAll('.mode-btn[data-mode]').forEach(function (btn) {
            btn.addEventListener('click', function () { switchMode(btn.dataset.mode); });
        });
        $('#reboot-btn').addEventListener('click', reboot);
    }

    // The whole game card opens the game's site, not only its link
    function initCardLinks() {
        document.querySelectorAll('.card[data-game]').forEach(function (card) {
            var game = null;
            GAMES.forEach(function (g) { if (g.id === card.dataset.game) game = g; });
            if (!game || !game.url) return;

            card.setAttribute('tabindex', '0');
            card.setAttribute('role', 'link');
            card.setAttribute('aria-label', 'Open ' + game.name + ' website');

            function openGame(e) {
                if (e.target.closest && e.target.closest('a')) return; // real links still work
                window.open(game.url, '_blank', 'noopener');
            }
            card.addEventListener('click', openGame);
            card.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openGame(e);
                }
            });
        });
    }

    // Global konami listener for modes whose own handlers don't cover it
    document.addEventListener('keydown', function (e) {
        if (state.mode === 'bbs') return; // handled in BBS input
        if (state.mode === 'terminal') return; // handled in term input
        if (state.mode === 'map') return; // handled in handleMapKeys
        handleKonami(e);
    });

    document.addEventListener('DOMContentLoaded', function () {
        initVisitorCounter();
        var hudGames = $('#hud-games');
        if (hudGames) hudGames.textContent = String(GAMES.length);
        var statGames = $('#stat-games');
        if (statGames) statGames.textContent = String(GAMES.length);
        initModeSwitcher();
        initCardLinks();
        initSearch();
        boot();
    });

})();

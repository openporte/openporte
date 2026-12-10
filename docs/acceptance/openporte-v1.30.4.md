# Acceptance criteria

Acceptance record for **v1.30.4**. Run the automated checks first, then the
manual wp-env steps. Tick the boxes as evidence while performing the release
validation (Phase 5 of `docs/release-preparation.md`).

Recorded 2026-12-10 on the `release/1.30.4` branch, on three wp-env benches
(Apache, MariaDB 11.8.10, no persistent object cache), each reset with
`cleanup --force` before its run. A patch release, validated in full to rule
out other WordPress 7.2 regressions beyond #165:

| Bench | PHP | WordPress | Plugins (not the defaults of `wp-init.sh`) |
| ----- | --- | --------- | ------------------------------------------- |
| Ceiling | 8.5.13 | 7.2 | WooCommerce 11.3.1, Contact Form 7 6.2.6, WPForms Lite 2.0.5.3, wpDiscuz 7.8.1, HTML Forms 1.7.2 (all latest) |
| Floor | 8.0.30 | 5.6.24 | Contact Form 7 5.4.2, WooCommerce 6.2.3, WPForms Lite 2.0.0.2, HTML Forms 1.6.4, Formidable 6.25.1, Forminator 1.33.0 (the floor table in `docs/maintenance-testing.md`); no wpDiscuz (#80) |
| Middle | 8.2.36 | 6.9.12 | Contact Form 7 6.1.7 and WooCommerce 11.0.1 (the newest supporting WP 6.9 / PHP 8.2), the rest latest |

The floor and middle pins were set in `tests/bin/wp-init.sh` for the run only,
then reverted. Playwright 1.65.1 (Chromium), Node 26.15.0, WP-CLI 3.0.1.
Unticked boxes were **not run** or **did not pass** this cycle; the note says
which and why.

## Automated checks

1. [X] `npm run release:check` — `php -l`/`bash -n` pass (blocking); PHPStan
       no errors. PHPCS: no finding in the plugin code; its 24 findings are all
       in a local, git-ignored Claude worktree under `.claude/worktrees/`,
       which does not ship
2. [X] PHPUnit unit suite (`npm run test:unit`) **green**, no skipped or risky tests
       (259 tests, 556 assertions)
3. [X] E2E suite (`cd tests/e2e && npm test`), ceiling bench: **98 of 98**,
       including the classic checkout "Create an account?" test that #165 broke
4. [X] Settings matrix over the Ajax transport (`npm run test:ajax`), ceiling
       bench: **61 of 61**
5. [X] Floor bench, E2E suite without the wpDiscuz driver
       (`MATRIX_DRIVERS=wordpress-comments,contact-form-7,wpforms,woocommerce-login,woocommerce-register`):
       **86 of 88**. The two failures are not 1.30.4 regressions, see (f.6) and
       (f.7). Ajax matrix: **51 of 51**
6. [X] Middle bench (PHP 8.2 / WP 6.9.12), E2E suite: **98 of 98**. Ajax
       matrix: **61 of 61**
7. [ ] OpenLiteSpeed bench — not run this cycle: no change touches the
       challenge endpoints or caching

## wp-env manual test steps

Tests **(a)**, **(b)** and **(c)** are our regression tests.

**(a) Self-hosted form submits and verifies**

1. [X] wp-env start (ceiling bench, see above)
2. [X] A fresh activation imported from ALTCHA keeps its mode; switched to
       Self-hosted, the REST, legacy REST and Ajax endpoints each return a
       fresh challenge (see (d))
3. [X] Enable an integration (WordPress → Comments)
4. [X] Submit a comment with the OpenPorte widget — the entry is created (E2E
       settings matrix, core comments driver, on all three benches)

**(b) Switching to "custom" mode shows the Challenge URL field**

1. [X] Custom mode enables the Challenge URL field immediately, and Self-hosted
       mode disables it (`admin-settings.spec.js`, on all three benches)

**(c) No PHP notices in wp-env logs, no error or warning in browser dev console**

1. [X] `debug.log` after the E2E runs holds no line from OpenPorte on any
       bench. Present and not ours: WooCommerce's PHP 8.5 `SplObjectStorage`
       deprecation (ceiling), its `_load_textdomain_just_in_time` notice and a
       missing attribute-taxonomies table at activation (ceiling and middle); Contact Form 7
       5.4.2's undefined `SERVER_NAME` under WP-CLI and a `sanitize_url`
       deprecation from another plugin (floor; OpenPorte never calls it)
2. [X] Browser console on the ceiling bench, Test Page and Contact Us: no
       error or warning (only jQuery Migrate's info log). The widget renders,
       starts as "unverified", and the no-JavaScript message stays hidden

**(d) Upgrade successful**

1. [X] ALTCHA 1.26.3 → OpenPorte 1.30.4 on the fresh ceiling bench
       (`tests/README.md`): Custom mode, a custom Challenge URL, complexity
       `high`, expiry 1800 and the Contact Form 7 integration copied to
       `openporte_*`; the signing secret unchanged; the `altcha_*` options
       kept; transport `rest`; all three endpoints answer 403 in Custom mode
       and a challenge in Self-hosted mode; `[altcha]` and `[openporte]` both
       render
2. [X] OpenPorte 1.30.3 → 1.30.4 on the ceiling bench, with the published
       WordPress.org zip (SHA-256 `520d0210879339312bea76c09276ea4faa430097cad6dad55407db4fec933fa7`)
       and the "Simulating a plugin update" method of `tests/README.md`: on the
       first request `openporte_version` moved to 1.30.4; the secret,
       complexity `high`, Ajax transport, replay limit 3 and the Contact Form 7
       integration kept; widgets point at the Ajax endpoint; assets load with
       `?ver=1.30.4`

**(e) PHP and WordPress compatibility verification**

1. [X] PHP 8.0 and WordPress 5.6 — oldest supported (5.6.24), see automated
       check 5
2. [X] PHP 8.2 and WordPress 6.9 — see automated check 6
3. [X] PHP 8.5 and WordPress 7.2 — newest PHP, newest WP; `Tested up to`
       raised to `7.2`

**(f) v1.30.4 fix (#165, PR #166)**

1. [X] WP 7.2 server HTML (`curl`, not the repaired DOM): the widget's
       `altcha-widget-wrap` `div` is closed right after the message, on Test
       Page (`[openporte]` and `[altcha]`); same on WP 6.9.12 and 5.6.24
2. [X] The message is `<div class="openporte-noscript" hidden>`; the
       `<noscript><style>` reveal is printed in the head. Chromium (Playwright
       1.65.1) on the bench, WP 7.2 and WP 6.9.12, Test Page and `wp-login.php`
       with login protection on (and Contact Us on 6.9.12): the message is
       hidden with JavaScript on and visible with JavaScript off
3. [X] WooCommerce classic checkout with login protection on, WP 7.2:
       order placed and account created (`woocommerce-checkout.spec.js`;
       failed before the fix, the checkout form stayed hidden)
4. [X] Unit: `NoscriptMessageTest`, with the shim's `wp_kses()` cutting at
       `<noscript>` as 7.2 does (automated check 2)
5. [X] Translations: the msgid "This form requires JavaScript!" is unchanged;
       a regenerated `.pot` differs from the shipped one only in header line
       order, so Phase 2 was skipped
6. [ ] Floor bench, block checkout "Create an account" — **fails, not
       OpenPorte**: WooCommerce 6.2.3 on WP 5.6 never renders the checkout
       block (`#email` never appears). Fails the same with OpenPorte
       deactivated
7. [ ] Floor bench, `shortcode-injection.spec.js` › `language:de_DE` —
       **fails, older than this release**: on WP 5.6 the widget strings stay
       English. Since 1.27.1 OpenPorte no longer calls
       `load_plugin_textdomain()`, and WP 5.6's just-in-time loading only
       reads `wp-content/languages/plugins/`, never the plugin's bundled
       `languages/` folder. WordPress.org has no `openporte` de_DE language
       pack to fill the gap. Probe: after `switch_to_locale('de_DE')`, core
       strings are German and OpenPorte's are English. On WP 6.9.12 the same
       test passes: core resolves the `openporte` domain to the plugin's own
       `languages/` folder. Not a 1.30.4 change; to be tracked separately

**(g) v1.30.3 checks (regression)**

1. [X] Contact Form 7 and HTML Forms render only `[openporte]`/`[altcha]` from
       the admin's template; shortcodes in URL parameters and refused
       submissions stay text (`shortcode-injection.spec.js`, ceiling bench,
       all 9 tests)

**(h) v1.30.2 to v1.30.0 checks (regression)**

1. [X] Accounts created at classic and block checkout and through
       `wp wc customer create` are not refused (`woocommerce-checkout.spec.js`,
       ceiling bench)
2. [X] Login challenge before the password, the WooCommerce-field routing on
       wp-login.php, and the replay limits 5 / 1 / 0 (`login-gate.spec.js`,
       `replay-limit.spec.js`, all three benches)
3. [X] Settings UI: Custom presets, Custom-mode greying, shared-secret actions
       (`admin-settings.spec.js`, `shared-secret.spec.js`, all three benches)
4. [X] Server-signature tokens and the token size limit (`VerifyPrimitivesTest`,
       in automated check 2)

**(i) WordPress Plugin Check**

1. [X] Plugin Check 2.2.0 on the ceiling bench (WP 7.2), with the release tree:
       no errors. One warning, `hidden_files` on `.distignore`: it lists
       itself, so it never reaches the package

**(j) Package**

1. [X] DIST_CHECK, deleted the local CLAUDE.md which is not yet in the
       `.distignore` list. The resulting zip for 1.30.4, is now clean.
       SHA-256 `c0921ca0db75ac7c68ab82b2ed55360a3e15df838b2d71537c9c951301a22664`

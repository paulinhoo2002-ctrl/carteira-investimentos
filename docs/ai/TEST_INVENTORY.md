# Inventário de testes (SM189.79A.1)

Gerado por `scripts/qa/test-inventory.js`. Fonte: `package.json` e árvore `tests/`.

## Contagens

- filesDiscovered: 545
- helpers: 60
- testFiles: 485
- probes: 46
- guards: 12
- executedByNpmTestTransitive: 189
- executedByOtherScriptsOnly: 63
- notExecutedByAnyScript: 235
- browserFiles: 166
- externalSignalFiles: 90

## Arquivos

| PATH | KIND | executado pela cadeia npm test | scripts | browser | sinais externos |
| --- | --- | --- | --- | --- | --- |
| tests/_probe-axe-detail.js | test | não | — | sim | firebase, external-url |
| tests/_probe-style.js | test | não | — | sim | firebase, external-url |
| tests/a11y-functional.test.js | test | sim | test:functional-e2e | sim | — |
| tests/analysis-destination.test.js | test | não | — | não | firebase |
| tests/api-yahoo-quote.test.js | test | sim | test:fase1 | não | market-data-network, external-url |
| tests/aportes-contributions-summary.test.js | test | não | — | não | — |
| tests/aportes-premium-clarity.smoke.test.js | test | não | — | sim | — |
| tests/aportes-session-mode.test.js | test | não | — | não | — |
| tests/apple-pass-wave-1.test.js | test | não | — | não | — |
| tests/apple-pass-wave-2.test.js | test | não | — | não | — |
| tests/apple-pass-wave-3.test.js | test | não | — | não | — |
| tests/asset-data-review-filter.test.js | test | não | — | não | — |
| tests/asset-detail-intelligence.test.js | test | sim | test:ui | não | market-data-network |
| tests/assets-consolidated-results.test.js | test | sim | test:fase1 | não | — |
| tests/assets-highlights-and-rf-parity.test.js | test | sim | test | não | — |
| tests/assets-performance-filter.smoke.test.js | test | não | — | sim | — |
| tests/ativos-premium-actions.smoke.test.js | test | sim | test | sim | — |
| tests/ativos-rf-summary.smoke.test.js | test | sim | test | sim | — |
| tests/audit-visual-canon.test.js | test | não | — | não | — |
| tests/auth-access-browser.test.js | test | não | test:auth-access-browser | sim | firebase, google-api, external-url |
| tests/auth-access-realtime.test.js | test | não | test:auth-access-emulator | não | firebase, google-api |
| tests/auth-access-security.test.js | test | não | test:auth-access-emulator | não | firebase, google-api |
| tests/auth-access-wiring.test.js | test | sim | test:auth-access | não | firebase |
| tests/auth-account-mode.test.js | test | sim | test:auth-access | não | — |
| tests/auth-boot.test.js | test | sim | test:auth-access | não | firebase |
| tests/authenticated-a11y-root-cause.test.js | test | sim | test:ui | não | — |
| tests/backup-encryption.test.js | test | sim | test:backup-restore | não | — |
| tests/backup-recovery-hardening.test.js | test | não | test:backup-recovery | não | market-data-network |
| tests/backup-restore-integration.test.js | test | sim | test:backup-restore | não | market-data-network |
| tests/backup-security-policy.test.js | test | sim | test:backup-restore | não | — |
| tests/basic-ui.test.js | test | sim | test:ui | não | — |
| tests/broker-note-inter.test.js | test | não | — | não | — |
| tests/chart-interaction-contract.test.js | test | não | — | não | — |
| tests/chrome-path-helper.test.js | test | sim | test:fase1 | sim | — |
| tests/cloud-sync-state.test.js | test | sim | test | não | — |
| tests/contributions-functional.e2e.test.js | test | não | — | sim | — |
| tests/corporate-events-core.test.js | test | sim | test | não | — |
| tests/corporate-events-parity.test.js | test | não | — | não | — |
| tests/corporate-events-providers.test.js | test | sim | test | não | market-data-network |
| tests/corporate-events-sync.test.js | test | sim | test | não | — |
| tests/csp-brapi-fallback.browser.test.js | test | sim | test:fase1 | sim | market-data-network, external-url |
| tests/dashboard-aportes-readability.smoke.test.js | test | não | — | sim | — |
| tests/dashboard-economic-result.test.js | test | sim | test:ui | não | — |
| tests/dashboard-financial-state-display.test.js | test | sim | test:fase1, test:ui | não | — |
| tests/dashboard-navigation-contract.test.js | test | sim | test:ui | não | — |
| tests/dashboard-patrimony-chart-correction.test.js | test | sim | test | não | — |
| tests/dashboard-premium-clarity.smoke.test.js | test | não | — | sim | — |
| tests/dashboard-recent-transactions.test.js | test | sim | test | sim | — |
| tests/data-audit-compatibility.test.js | test | não | — | não | — |
| tests/design-system-foundation.test.js | test | não | — | não | — |
| tests/design-system-irpf-pilot.test.js | test | não | — | não | — |
| tests/design-system-pilot.test.js | test | não | — | não | — |
| tests/design-system-rf-pilot.test.js | test | não | — | não | — |
| tests/design-system-settings-pilot.test.js | test | não | — | não | — |
| tests/dividend-intelligence.test.js | test | sim | test:performance | não | — |
| tests/dividend-review-queue.test.js | helper | não | — | não | — |
| tests/dividendos-clear-filters.smoke.test.js | test | não | — | sim | — |
| tests/dividendos-matriz-discovery.smoke.test.js | test | não | — | sim | — |
| tests/dividendos-matriz-legibilidade.smoke.test.js | test | não | — | sim | — |
| tests/dividendos-premium-clarity.smoke.test.js | helper | não | — | sim | — |
| tests/dividends-annual-matrix-filters.smoke.test.js | test | não | — | sim | — |
| tests/dividends-annual-matrix-filters.test.js | test | sim | test | não | — |
| tests/dividends-final-polish.test.js | test | não | — | não | — |
| tests/dividends-p0-ux.smoke.test.js | test | não | — | sim | — |
| tests/dividends-premium-charts.test.js | test | sim | test | sim | — |
| tests/dividends-summary-clarity.smoke.test.js | test | não | — | sim | — |
| tests/dividends-summary-clarity.test.js | test | sim | test | não | — |
| tests/dividends-visual-refinement.test.js | helper | sim | test | não | — |
| tests/e2e-auth-mode.test.js | test | sim | test:local-synthetic | não | firebase |
| tests/executive-reporting.test.js | test | sim | test:ui | não | — |
| tests/executive-screens-refinement-10.smoke.test.js | test | não | — | sim | — |
| tests/fase1-registration.test.js | test | sim | test:fase1 | não | market-data-network |
| tests/fase1a-financial-equivalence.test.js | test | não | test:fase1a-baseline | sim | — |
| tests/fase1a-golden-guard.test.js | test | sim | test:fase1 | não | — |
| tests/fase1a-golden.test.js | test | sim | test:fase1 | não | — |
| tests/fase1b-daily-variation.test.js | test | sim | test:fase1 | sim | market-data-network |
| tests/fase1c-br-format.test.js | test | sim | test:fase1 | sim | — |
| tests/fase1c-export-integrity.test.js | test | sim | test:fase1 | sim | — |
| tests/fase1c-indicator-states.test.js | test | sim | test:fase1 | sim | — |
| tests/fase1c-monte-carlo.test.js | test | sim | test:fase1 | sim | — |
| tests/fase1d-dashboard-rankings.test.js | test | sim | test:fase1 | sim | — |
| tests/fase1d-language.test.js | test | sim | test:fase1 | sim | — |
| tests/fase1d-quality.test.js | test | sim | test:fase1 | sim | — |
| tests/finance-core.test.js | test | sim | test:finance | não | — |
| tests/financial-data-legibility.test.js | test | não | — | não | — |
| tests/financial-experience-clarity.test.js | test | sim | test:ui | não | — |
| tests/financial-scope-guard.test.js | test | sim | test:sm189-77e | não | — |
| tests/fixed-income-benchmark-provider.test.js | test | sim | test | não | market-data-network |
| tests/fixed-income-economic-evidence-provider.test.js | test | sim | test:finance | não | — |
| tests/fixed-income-economic-result-adapter.test.js | test | sim | test:finance | não | — |
| tests/fixed-income-economic-result-engine.test.js | test | sim | test:finance | não | — |
| tests/fixed-income-issuer-sort.test.js | test | sim | test:ui | não | — |
| tests/fixed-income-total-return-ui.browser.test.js | test | não | test:rf-semantic-browser | sim | — |
| tests/fixed-income-total-return-ui.test.js | test | sim | test | não | market-data-network |
| tests/fixed-income-trust.test.js | test | não | — | não | — |
| tests/fixed-income-valuation-contract.test.js | test | não | — | não | — |
| tests/fixtures/qa-no-tty.js | helper | não | — | não | — |
| tests/fp-design-system.test.js | test | sim | test | sim | — |
| tests/goals-contextual-continuity.test.js | test | não | — | não | — |
| tests/goals-functional.e2e.test.js | test | não | — | sim | — |
| tests/governance-skills-policy.test.js | test | não | test:skills-routing | não | firebase |
| tests/helpers/chrome-path.js | helper | não | — | sim | — |
| tests/helpers/fase1-snapshot.js | helper | não | — | sim | — |
| tests/helpers/financial-scope-guard.js | helper | não | — | não | — |
| tests/helpers/fp-rich-fixture.js | helper | não | — | não | — |
| tests/helpers/golden-token-changes.js | helper | não | — | não | — |
| tests/helpers/scan-lang.js | helper | não | — | sim | — |
| tests/helpers/v17-fin-fixture.js | helper | não | — | não | — |
| tests/helpers/v289-visual-fixtures.js | helper | não | — | não | — |
| tests/historical-coverage-engine.test.js | test | não | — | não | — |
| tests/historical-performance-engine.test.js | test | sim | test:performance, test:v248 | não | — |
| tests/import-center-architecture.test.js | test | não | — | não | firebase |
| tests/import-center-core.test.js | test | sim | test:import-center, test:ui | não | — |
| tests/import-fixture-manifest.test.js | test | não | — | não | — |
| tests/income-linkage-reconciliation.test.js | test | sim | test | não | market-data-network |
| tests/index-integrity.test.js | test | não | — | não | — |
| tests/inline-script-syntax.test.js | test | não | — | não | — |
| tests/ipca-list-diagnostics.test.js | test | não | — | não | — |
| tests/ir2026-annual-state-machine.test.js | test | não | — | não | — |
| tests/ir2026-audit-api.test.js | test | não | — | não | — |
| tests/ir2026-contracts.test.js | test | não | — | não | — |
| tests/ir2026-darf-guard.test.js | test | não | — | não | — |
| tests/ir2026-fees-irrf-losses.test.js | test | não | — | não | — |
| tests/ir2026-hardening.test.js | test | não | — | não | — |
| tests/ir2026-ingest.test.js | test | não | — | não | — |
| tests/ir2026-matcher.test.js | test | não | — | não | — |
| tests/ir2026-matrix-blockers-coverage.test.js | test | não | — | não | — |
| tests/ir2026-monthly-dryrun.test.js | test | não | — | não | — |
| tests/ir2026-monthly-state-machine.test.js | test | não | — | não | — |
| tests/ir2026-opening-evidence.test.js | test | não | — | não | — |
| tests/ir2026-opening-v1.test.js | test | não | — | não | — |
| tests/ir2026-precedence.test.js | test | não | — | não | — |
| tests/ir2026-promotion.test.js | test | não | — | não | — |
| tests/ir2026-real-dry-run.test.js | test | não | — | não | — |
| tests/ir2026-rule-authority.test.js | test | não | — | não | external-url |
| tests/ir2026-tax-ledger.test.js | test | não | — | não | — |
| tests/ir2026-ui-readiness.test.js | test | não | — | não | — |
| tests/irpf-surface.smoke.test.js | test | não | — | sim | — |
| tests/lancamentos-summary-contract.test.js | test | sim | test:ui | não | — |
| tests/legacy-assets-active-wallet-host.smoke.test.js | test | não | — | sim | — |
| tests/legacy-assets-active-wallet-host.test.js | test | não | test:modern | não | — |
| tests/legacy-assets-runtime-map.test.js | test | não | — | não | — |
| tests/legacy-reports-source.test.js | test | não | — | não | firebase |
| tests/load-integration.test.js | test | sim | test:load | não | firebase, market-data-network |
| tests/local-http-server.js | helper | não | qa:serve:legacy, qa:local-synthetic, qa:start-server | não | google-api, market-data-network, external-url |
| tests/local-http-server.test.js | test | sim | test:qa-harness, test:local-synthetic | não | market-data-network |
| tests/local-synthetic-qa-runtime.test.js | test | sim | test:local-synthetic | não | firebase |
| tests/local-synthetic-qa.browser.test.js | test | não | test:local-synthetic:browser | sim | firebase, google-api |
| tests/m554-history-coverage.test.js | test | não | — | não | — |
| tests/m562-dividends-premium.test.js | test | não | — | não | — |
| tests/m567-functional-coverage.e2e.test.js | test | sim | test:functional-e2e | sim | — |
| tests/m568-provento-edit.e2e.test.js | test | sim | test:functional-e2e | sim | — |
| tests/m592-owner-only-rules-emulator.test.js | test | não | — | não | firebase, google-api, external-url |
| tests/m594-real-rules-matrix.test.js | test | não | test:m594-real-rules-emulator | não | firebase, google-api |
| tests/m862-ux-hardening.test.js | test | sim | test | não | — |
| tests/market-data-providers.test.js | test | sim | test | não | market-data-network |
| tests/mobile-overflow-controls.smoke.test.js | test | não | — | sim | — |
| tests/modern-architecture-decision.test.js | test | não | — | não | — |
| tests/modern-assets-readonly-page.test.js | test | não | test:modern | não | — |
| tests/modern-base.test.js | test | não | test:modern | não | firebase |
| tests/modern-button-input-pilot.test.js | test | não | — | não | — |
| tests/modern-contributions-explainable-page.test.js | test | não | test:modern | não | — |
| tests/modern-dashboard-shared-components.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-asof-host-path.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-asset-identity.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-bcb-ipca-fetcher.test.js | test | não | — | não | market-data-network |
| tests/modern-fixed-income-cdi-contract-parser.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-cdi-daily-factor-provider.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-cdi-rate-engine.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-financial-asof.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-fixed-rate-engine.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-fixed-rate-position.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-ipca-index-diagnostics.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-legacy-fixed-rate-position.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-legacy-rfevents-adapter.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-movement-model.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-rate-parser.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-readonly-page.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-readonly-projection.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-readonly-valuation.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-supplement-builder.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-valuation-state.test.js | test | não | — | não | — |
| tests/modern-fixed-income-vertical-integration.test.js | test | não | test:modern | não | — |
| tests/modern-fixed-income-weekdays.test.js | test | não | test:modern | não | — |
| tests/modern-goals-bridge-adapter.test.js | test | não | test:modern | não | — |
| tests/modern-goals-contract.test.js | test | não | test:modern | não | — |
| tests/modern-goals-milestones.test.js | test | não | — | não | — |
| tests/modern-goals-page-readonly.test.js | test | não | — | não | — |
| tests/modern-goals-page.test.js | test | não | test:modern | não | — |
| tests/modern-goals-runtime.test.js | test | não | — | não | — |
| tests/modern-goals-source.test.js | test | não | — | não | — |
| tests/modern-goals-viewmodel.test.js | test | não | — | não | — |
| tests/modern-host-source.test.js | test | não | test:modern | não | — |
| tests/modern-host.smoke.test.js | test | não | — | sim | — |
| tests/modern-host.test.js | test | não | test:modern | não | firebase |
| tests/modern-income-readonly-page.test.js | test | não | test:modern | não | — |
| tests/modern-net-worth-page.test.js | test | não | test:modern | não | — |
| tests/modern-overview-page.test.js | test | não | test:modern | não | — |
| tests/modern-rebalance-page.test.js | test | não | test:modern | não | — |
| tests/modern-reports-bridge.test.js | test | não | test:modern | não | — |
| tests/modern-reports-integration.test.js | test | não | test:modern | não | firebase |
| tests/modern-reports-refresh.test.js | test | não | test:modern | não | — |
| tests/modern-returns-page.test.js | test | não | test:modern | não | — |
| tests/modern-select-pilot.test.js | test | não | — | não | — |
| tests/modern-shell-navigation.test.js | test | não | test:modern | não | — |
| tests/modern-shell.smoke.test.js | test | não | — | sim | — |
| tests/monthly-preauth.test.js | test | não | — | não | — |
| tests/movement-id-comparison.test.js | test | não | — | não | — |
| tests/official-document-parser.test.js | test | sim | test | não | market-data-network, external-url |
| tests/official-events-runtime.test.js | test | sim | test | não | market-data-network, external-url |
| tests/package2-dashboard-panel.test.js | test | sim | test | não | — |
| tests/package2-v3-local.test.js | test | não | — | não | — |
| tests/performance-intelligence.test.js | test | sim | test:performance | não | — |
| tests/performance-reports.test.js | test | sim | test:performance | não | — |
| tests/persistence-core.test.js | test | sim | test:persistence | não | market-data-network |
| tests/phase-19-insight-hub.test.js | test | não | — | não | — |
| tests/phase-194-asset-detail-interpretation.test.js | test | sim | test:ui | não | — |
| tests/phase-194-chart-accessibility.test.js | test | não | — | não | — |
| tests/phase-194-dashboard-executive-context.test.js | test | não | — | não | — |
| tests/phase-194-responsive-contract.test.js | test | não | — | não | firebase |
| tests/phase-198-production-system-audit.test.js | test | não | — | não | — |
| tests/phase-2-assets-analysis-intelligence.test.js | test | não | — | não | — |
| tests/phase-2-dashboard-intelligence.test.js | test | sim | test | não | — |
| tests/phase-2-fast-contributions.test.js | test | não | — | não | — |
| tests/phase-2-goals-projections.test.js | test | não | — | não | — |
| tests/phase-2-safe-automation-foundation.test.js | test | não | — | não | firebase |
| tests/phase-200-future-sequence.guard.js | helper | não | — | não | — |
| tests/phase-202-assets-performance-overview.guard.js | helper | não | — | não | — |
| tests/phase-202-assets-performance-overview.test.js | test | sim | test | não | — |
| tests/phase-204-evolution-audit.guard.js | test | não | — | não | — |
| tests/phase-204a-dashboard-highlights.guard.js | test | não | — | não | — |
| tests/phase-204a-dashboard-highlights.test.js | test | sim | test | não | — |
| tests/phase-204a-documentary-closure.guard.js | test | não | — | não | firebase |
| tests/phase-204b-documentary-closure.guard.js | test | não | — | não | — |
| tests/phase-204b-monthly-income-history.guard.js | test | não | — | não | — |
| tests/phase-204b-monthly-income-history.test.js | test | não | — | não | — |
| tests/phase-206-documentary-closure.guard.js | test | não | — | não | — |
| tests/phase-206-financial-goals.guard.js | test | não | — | não | — |
| tests/phase-206-financial-goals.test.js | test | não | — | não | — |
| tests/phase-208-data-quality.guard.js | test | não | — | não | — |
| tests/phase-208-data-quality.test.js | test | não | — | não | — |
| tests/phase-208-documentary-closure.guard.js | test | não | — | não | — |
| tests/phase-214-documentary-closure.guard.js | test | não | — | não | firebase |
| tests/phase-3-1-compact-desktop.test.js | test | não | — | não | — |
| tests/phase-3-2-1-ativos-stability.test.js | test | não | — | não | — |
| tests/phase-3-2-3-dashboard-assets-visual.test.js | test | não | — | não | — |
| tests/phase-3-2-4-assets-desktop-list.test.js | test | sim | test | não | — |
| tests/phase-3-2-5-assets-intelligence.test.js | test | não | — | não | — |
| tests/phase-3-2-5b-assets-final-visual.test.js | test | não | — | não | — |
| tests/phase-3-2-5c-full-asset-information.test.js | test | não | — | não | — |
| tests/phase-3-2-5d-assets-historical-restore.test.js | test | não | — | não | — |
| tests/phase-3-2-daily-operations.test.js | test | não | — | não | — |
| tests/phase-3-3-dividendos-canonical.test.js | test | sim | test | não | — |
| tests/phase-3-3-productivity.test.js | test | sim | test | não | — |
| tests/phase-4-automation-safety.test.js | test | sim | test | não | firebase |
| tests/phase-4a-import-foundation.test.js | test | sim | test | não | — |
| tests/phase-4b-historical-import.test.js | test | sim | test | não | — |
| tests/phase-4c-historical-reconstruction.test.js | test | sim | test | não | — |
| tests/phase-4d-brokerage-professional.test.js | test | sim | test | não | — |
| tests/phase-4g-import-center.test.js | test | sim | test | não | — |
| tests/phase-4h-origin-isolation.test.js | test | não | — | sim | firebase |
| tests/portfolio-allocation-intelligence.test.js | test | sim | test:ui | não | — |
| tests/portfolio-analysis-modes.test.js | test | sim | test | não | — |
| tests/portfolio-cash-flow-classifier.test.js | test | não | — | não | — |
| tests/portfolio-data-trust-ui.test.js | test | sim | test:ui | não | — |
| tests/portfolio-data-trust.test.js | test | não | — | não | market-data-network |
| tests/portfolio-economic-result.test.js | test | sim | test:finance | não | firebase |
| tests/portfolio-event-timeline-ui-contract.test.js | test | sim | test:ui | não | — |
| tests/portfolio-event-timeline.test.js | test | sim | test:ui | não | — |
| tests/portfolio-global-search.test.js | test | não | — | não | — |
| tests/portfolio-history-core.test.js | test | não | — | não | — |
| tests/portfolio-intelligence.test.js | test | não | — | não | — |
| tests/portfolio-movement-contract.test.js | test | não | — | não | — |
| tests/portfolio-movement-preview-ui.test.js | test | não | — | não | — |
| tests/portfolio-performance.test.js | test | sim | test | não | — |
| tests/portfolio-report-model.test.js | test | sim | test:ui | não | — |
| tests/portfolio-report-readiness.test.js | test | não | — | não | — |
| tests/portfolio-runtime-stores.test.js | test | sim | test | não | — |
| tests/position-baseline.test.js | test | sim | test:sm189-74 | não | — |
| tests/position-reconciliation.test.js | test | sim | test:sm189-72-73 | não | — |
| tests/preview-hostname-guard.test.js | test | não | — | não | — |
| tests/product-integration-premium.smoke.test.js | test | não | — | sim | — |
| tests/product-simplification-9.smoke.test.js | test | não | — | sim | — |
| tests/product-usability-02-search.smoke.test.js | test | não | — | sim | — |
| tests/product-usability-03-shell.smoke.test.js | test | não | — | não | — |
| tests/protected-qa-cloud-hydration.test.js | test | não | — | não | — |
| tests/protected-read-only-qa.test.js | test | não | — | não | — |
| tests/provento-operational-ux.smoke.test.js | test | não | — | sim | — |
| tests/pwa-update-ux.smoke.test.js | test | não | — | sim | — |
| tests/qa-background.test.js | test | não | — | não | — |
| tests/qa-hosted-session-persistence.manual-test.js | helper | não | — | não | google-api, external-url |
| tests/qa-lifecycle.test.js | test | não | test:qa-lifecycle | não | — |
| tests/qa-probes/m-dashboard-metrics-e2e.test.js | test | não | — | sim | firebase, external-url |
| tests/qa-probes/m1111-qa-visual-screenshots.js | helper | não | — | sim | — |
| tests/qa-probes/m1401-passive-income-projection.test.js | helper | não | — | não | — |
| tests/qa-probes/m1411-dividend-evolution.test.js | helper | não | — | não | — |
| tests/qa-probes/m1421-asset-class-comparison.test.js | helper | não | — | não | — |
| tests/qa-probes/m1431-wealth-goals.test.js | helper | não | — | não | — |
| tests/qa-probes/m1441-financial-insights.test.js | helper | não | — | não | — |
| tests/qa-probes/m1451-code-splitter.test.js | helper | não | — | não | — |
| tests/qa-probes/m1471-memory-profiler.test.js | helper | não | — | não | — |
| tests/qa-probes/m1481-bundle-analyzer.test.js | helper | não | — | não | — |
| tests/qa-probes/m1491-performance-budgets.test.js | helper | não | — | não | — |
| tests/qa-probes/m1681-sw-lifecycle-diagnostic.js | helper | não | — | sim | — |
| tests/qa-probes/m1751-financial-independent-audit.js | helper | não | — | não | — |
| tests/qa-probes/m567-2-delivery-shots.js | helper | não | — | sim | — |
| tests/qa-probes/m567-3-drilldown-probe.js | helper | não | — | sim | — |
| tests/qa-probes/m567-3-rf-row.js | helper | não | — | sim | — |
| tests/qa-probes/m567-3-rf-sec-state.js | helper | não | — | sim | — |
| tests/qa-probes/m567-3-structure-probe.js | helper | não | — | sim | — |
| tests/qa-probes/m567-4-delivery-shots.js | helper | não | — | sim | — |
| tests/qa-probes/m567-4-visual-measure.js | helper | não | — | sim | — |
| tests/qa-probes/m567-5-bp-contrast-probe.js | helper | não | — | sim | — |
| tests/qa-probes/m567-5-rf-button-probe.js | helper | não | — | sim | — |
| tests/qa-probes/m567-chart-axis-probe.js | helper | não | — | sim | — |
| tests/qa-probes/m567-disclosure-probe.js | helper | não | — | sim | — |
| tests/qa-probes/m567-disclosure-visibility-probe.js | helper | não | — | sim | — |
| tests/qa-probes/m567-font-probe.js | helper | não | — | sim | — |
| tests/qa-probes/m567-route-audit.js | test | não | — | sim | — |
| tests/qa-probes/m568-delivery-shots.js | helper | não | — | sim | — |
| tests/qa-probes/m568-global-audit.js | helper | não | — | sim | — |
| tests/qa-probes/m568-touch-probe.js | helper | não | — | sim | — |
| tests/qa-probes/m785-browser-nopass-export.js | helper | não | — | sim | — |
| tests/qa-probes/m862-ux-browser-verify.js | helper | não | — | sim | — |
| tests/qa-probes/m866-session-check.js | helper | não | — | não | — |
| tests/qa-probes/m867-auth-prod-qa.js | helper | não | — | não | — |
| tests/qa-probes/m878-direct.js | helper | não | — | sim | — |
| tests/qa-probes/m878-esc-verify.js | helper | não | — | sim | — |
| tests/qa-probes/m903-baseline-timing.js | helper | não | — | sim | — |
| tests/qa-probes/m903-esc-beacon.js | helper | não | — | sim | — |
| tests/qa-probes/m903-esc-diag.js | helper | não | — | não | — |
| tests/qa-probes/m903-live-prod-qa.js | helper | não | — | não | — |
| tests/qa-probes/m903-reload-recheck.js | helper | não | — | não | — |
| tests/qa-probes/m978-local-cold-load.js | helper | não | — | sim | — |
| tests/qa-probes/orphan-failure-detail.js | helper | não | — | não | — |
| tests/qa-probes/orphan-test-scan.js | helper | não | — | não | — |
| tests/quick-movement-auto-metadata.test.js | test | não | — | não | — |
| tests/quick-movement-inline-errors.smoke.test.js | test | não | — | sim | — |
| tests/quick-movement-inline-errors.test.js | test | sim | test | não | — |
| tests/quick-movement-manual-overrides.test.js | test | não | — | não | — |
| tests/quick-movement-metadata-feedback.test.js | test | não | — | não | — |
| tests/quick-movement-modal-a11y.test.js | test | sim | test:ui | não | — |
| tests/quick-movement-required-date.smoke.test.js | test | não | — | sim | — |
| tests/quick-movement-required-date.test.js | test | não | — | não | — |
| tests/quick-movement-strict-numeric-input.smoke.test.js | test | não | — | sim | — |
| tests/quick-movement-strict-numeric-input.test.js | test | não | — | não | — |
| tests/readonly-contract-architecture.test.js | test | sim | test:modern, test | não | firebase |
| tests/readonly-report-session-context.test.js | test | não | test:modern | não | — |
| tests/readonly-report-session-history.test.js | test | não | test:modern | não | external-url |
| tests/readonly-reports-data-contract.test.js | test | sim | test:modern, test | não | — |
| tests/rebalance-asset-suggestions.test.js | test | não | — | não | — |
| tests/rebalance-scenario-comparison.test.js | test | não | — | não | — |
| tests/rebalance-visual-canon.test.js | test | não | — | não | — |
| tests/reconciliation-engine.test.js | test | sim | test:sm189-72-73 | não | — |
| tests/release-config.test.js | test | não | — | não | — |
| tests/rentability-contextual-assets.test.js | test | não | — | não | — |
| tests/rentability-visual-canon.test.js | test | não | — | não | — |
| tests/repeat-contribution-draft.test.js | test | não | — | não | — |
| tests/replace-dividends-integrity.test.js | test | não | — | não | — |
| tests/report-asset-row.test.js | test | sim | test:extraction | não | market-data-network |
| tests/reports-decision-center.test.js | test | não | — | não | — |
| tests/reports-export-context.test.js | test | não | — | não | — |
| tests/reports-functional.e2e.test.js | test | não | — | sim | — |
| tests/reports-kpi-readability.smoke.test.js | test | não | — | sim | — |
| tests/reports-patrimony-truth.test.js | test | não | — | sim | — |
| tests/reports-premium-layout.smoke.test.js | test | não | — | sim | — |
| tests/reports-responsive-matrix.test.js | test | não | — | sim | — |
| tests/reports-visual-canon.test.js | test | não | — | não | — |
| tests/rf-actions-visual-polish.smoke.test.js | test | não | — | sim | — |
| tests/rf-assets-editor-integration.smoke.test.js | test | não | — | sim | — |
| tests/rf-contextual-history.test.js | helper | não | — | não | — |
| tests/rf-dividend-reconciliation.test.js | test | não | — | não | — |
| tests/rf-end-to-end-closure.test.js | test | não | — | não | — |
| tests/rf-income-classifier.test.js | test | sim | test | não | — |
| tests/rf-maturity-review-queue.test.js | test | não | — | não | — |
| tests/rf-movement-flow.test.js | test | não | — | não | — |
| tests/rf-movement-in-contributions.test.js | test | não | — | não | — |
| tests/rf-partial-redemption.smoke.test.js | test | não | — | sim | — |
| tests/rf-quick-summary-regression.smoke.test.js | test | não | — | sim | — |
| tests/rf-reconciliation-audit.test.js | test | não | — | não | — |
| tests/rf-reconstruction.test.js | test | sim | test | não | — |
| tests/rf-redemption-asset-edit-quote-refresh.test.js | test | não | — | não | — |
| tests/rf-redemption-p0-ux.smoke.test.js | test | não | — | sim | — |
| tests/rf-semantic-safety.test.js | test | sim | test:finance | não | — |
| tests/rf-table-width-optimization.smoke.test.js | test | não | test:visual-regression | sim | — |
| tests/rf-ux-simplification.smoke.test.js | test | não | — | sim | — |
| tests/safe-area.smoke.test.js | test | não | — | sim | — |
| tests/save-load-roundtrip.test.js | test | sim | test:roundtrip | não | firebase, market-data-network |
| tests/security-csp-headers.test.js | test | não | — | não | firebase, google-api, market-data-network |
| tests/security-csp-meta.test.js | test | não | — | não | — |
| tests/security-deps.test.js | test | não | — | não | — |
| tests/security-firebase-rules.test.js | test | não | — | não | — |
| tests/security-headers.test.js | test | não | — | não | — |
| tests/security-hsts.test.js | test | não | — | não | — |
| tests/security-permissions-policy.test.js | test | não | — | não | — |
| tests/security-regression.test.js | test | não | — | não | firebase |
| tests/security-secrets.test.js | test | não | — | não | firebase, external-url |
| tests/security-sri-hashes.test.js | test | não | — | não | google-api |
| tests/security-sri.test.js | test | não | — | não | google-api |
| tests/service-worker-update-reliability.test.js | test | sim | test | sim | google-api |
| tests/settings-premium-layout.smoke.test.js | test | não | — | sim | — |
| tests/settings-safety.test.js | test | não | — | não | — |
| tests/simplify-sale-flow.test.js | test | não | — | não | — |
| tests/skills-router.test.js | test | não | test:skills-routing | sim | firebase |
| tests/skills-routing.test.js | test | não | test:skills-routing | sim | — |
| tests/sm189-37-firebase-preview-config.test.js | test | não | — | não | firebase, external-url |
| tests/sm189-37-qa-preview-auth.test.js | test | não | — | não | firebase |
| tests/sm189-37-qa-preview-rules-emulator.test.js | test | não | test:sm189-37-qa-rules | não | firebase, google-api, external-url |
| tests/sm189-60-ux-acceptance.browser.test.js | test | não | — | sim | firebase, google-api |
| tests/sm189-63-result-tone.browser.test.js | test | não | — | sim | — |
| tests/sm189-64-percent-denominator.browser.test.js | test | não | — | sim | — |
| tests/sm189-65-percent-sources.browser.test.js | test | não | — | sim | — |
| tests/sm189-68b-cumulative-contract.browser.test.js | test | não | — | sim | — |
| tests/sm189-72-layout.browser.test.js | test | não | — | sim | — |
| tests/sm189-72-sidebar-navigation.browser.test.js | test | não | — | sim | — |
| tests/sm189-72b1-reports.browser.test.js | test | não | — | sim | — |
| tests/sm189-72b2-dividends.browser.test.js | test | não | — | sim | — |
| tests/sm189-72b6-mobile-compact.browser.test.js | test | sim | test:sm189-72-73 | sim | — |
| tests/sm189-72b7-more-modes.browser.test.js | test | sim | test:sm189-72-73 | sim | — |
| tests/sm189-72b7-reports-period.browser.test.js | test | sim | test:sm189-72-73 | sim | — |
| tests/sm189-73-cross-tab-suzb3.browser.test.js | test | sim | test:sm189-72-73 | sim | — |
| tests/sm189-74-reconciliation-flow.browser.test.js | test | sim | test:sm189-74 | sim | — |
| tests/sm189-74-schema-compat.browser.test.js | test | sim | test:sm189-74 | sim | — |
| tests/sm189-74b-matrix.browser.test.js | test | sim | test:sm189-74 | sim | — |
| tests/sm189-74b-visibility.browser.test.js | test | sim | test:sm189-74 | sim | — |
| tests/sm189-75-flows.browser.test.js | test | sim | test:sm189-75 | sim | — |
| tests/sm189-76-engine.test.js | test | sim | test:sm189-76 | não | — |
| tests/sm189-76-flows.browser.test.js | test | sim | test:sm189-76 | sim | — |
| tests/sm189-77-cross-tab.browser.test.js | test | sim | test:sm189-77 | sim | — |
| tests/sm189-77b-flows.browser.test.js | test | sim | test:sm189-77 | sim | — |
| tests/sm189-77b-realized.test.js | test | sim | test:sm189-77 | não | — |
| tests/sm189-77e-reports-semantics.browser.test.js | test | sim | test:sm189-77e | sim | — |
| tests/sm189-77e-responsive-edges.browser.test.js | test | sim | test:sm189-77e | sim | — |
| tests/sm189-77f-income-coverage.browser.test.js | test | sim | test:sm189-77f | sim | — |
| tests/sm189-77g-suzb3-reconciliation.test.js | test | sim | test:sm189-77f | sim | — |
| tests/sm189-77i-valuation.browser.test.js | test | sim | test:sm189-77f | sim | — |
| tests/sm189-77j-b3-import.browser.test.js | test | sim | test:sm189-77f | sim | — |
| tests/sm189-77j-real-noquote.browser.test.js | test | sim | test:sm189-77f | sim | — |
| tests/sm189-77k-reload-suzb3.browser.test.js | test | sim | test:sm189-77f | sim | — |
| tests/sm189-77k-resolved-value.browser.test.js | test | sim | test:sm189-77f | sim | market-data-network |
| tests/sm189-77l-irpf-informational.browser.test.js | test | sim | test:sm189-77m | sim | — |
| tests/sm189-77l-save-recovery.browser.test.js | test | sim | test:sm189-77m | sim | firebase |
| tests/sm189-77l-save-recovery.test.js | test | sim | test:sm189-77m | não | firebase |
| tests/sm189-77m-cloud-sync-status.test.js | test | sim | test:sm189-77m | não | firebase |
| tests/sm189-77m-persistence-negative-controls.test.js | test | sim | test:sm189-77m | não | firebase |
| tests/sm189-78k-keyboard-contracts.browser.test.js | test | sim | test | sim | — |
| tests/sm189-78k-responsive-contracts.browser.test.js | test | sim | test | sim | — |
| tests/sm189-78k-sidebar-a11y.browser.test.js | test | sim | test | sim | — |
| tests/sm189-79a-functional.browser.test.js | test | sim | test | sim | — |
| tests/sm189-79a-homologacao.browser.test.js | test | sim | test | sim | — |
| tests/tablet-tab-overflow.smoke.test.js | test | não | — | sim | — |
| tests/tax-cost-basis-intelligence.test.js | test | sim | test:performance | não | — |
| tests/touch-targets.smoke.test.js | test | não | — | sim | — |
| tests/ui-touch-targets-44px.smoke.test.js | test | não | — | sim | — |
| tests/utility-touch-targets.smoke.test.js | test | sim | test | sim | — |
| tests/v16-ativos-premium.test.js | test | sim | test | sim | — |
| tests/v16-axe-interactive.test.js | test | sim | test | sim | — |
| tests/v16-e1-passive-income-projection.test.js | test | sim | test:v16-e1 | não | — |
| tests/v16-e21-passive-income-read-contract.test.js | test | sim | test:v16-e21 | não | — |
| tests/v16-global-quality.test.js | test | sim | test | sim | — |
| tests/v16-lancamentos-premium.test.js | test | sim | test | sim | — |
| tests/v17-financial-screens.test.js | test | sim | test | sim | — |
| tests/v18-remaining-screens.test.js | test | sim | test | sim | — |
| tests/v19-dashboard-dividends.test.js | test | sim | test | sim | — |
| tests/v190-release-usability.test.js | test | não | — | não | — |
| tests/v198-daily-use-contract.test.js | test | não | — | não | — |
| tests/v20-premium-experience.test.js | test | sim | test | sim | — |
| tests/v200-dashboard-assets-ux.test.js | test | não | — | não | — |
| tests/v201-cloud-sync-resilience.test.js | test | sim | test | não | — |
| tests/v208-income-transactions.test.js | test | sim | test | não | — |
| tests/v210-income-quality.test.js | test | não | — | não | — |
| tests/v213-asset-detail-trust.test.js | test | sim | test:ui | não | — |
| tests/v213-transaction-trust.test.js | test | não | — | não | market-data-network |
| tests/v213-transactions-ui.test.js | test | sim | test | sim | — |
| tests/v215-fixed-income-trust.test.js | test | não | — | não | firebase |
| tests/v215-fixed-income-ui.test.js | test | não | — | sim | — |
| tests/v219-qa-guard.test.js | test | sim | test:ui | não | firebase |
| tests/v245-import-center-2.test.js | test | sim | test:import-center, test:ui | não | — |
| tests/v246-market-data.test.js | test | não | — | não | market-data-network |
| tests/v247-corporate-events-center.test.js | test | sim | test:ui, test | não | — |
| tests/v247-corporate-events-index.test.js | test | sim | test:ui | não | — |
| tests/v247-corporate-events-shadow.test.js | test | sim | test:ui, test | não | external-url |
| tests/v248-history-performance-ui.test.js | test | sim | test:performance, test:v248 | não | — |
| tests/v249-backup-recovery.test.js | test | sim | test:performance, test:v249 | não | market-data-network |
| tests/v249-backup-ui.test.js | test | sim | test:performance, test:v249 | não | market-data-network |
| tests/v250-performance-offline-pwa.test.js | test | sim | test:performance | não | — |
| tests/v250b-offline-authenticated-shell.test.js | test | sim | test:performance | não | firebase |
| tests/v253-dividend-ui.test.js | test | sim | test:ui | não | — |
| tests/v254-tax-ui.test.js | test | sim | test:ui | não | — |
| tests/v255-historical-reconstruction-ui.test.js | test | sim | test:ui, test:performance | não | — |
| tests/v255-historical-reconstruction.test.js | test | sim | test:performance | não | — |
| tests/v256-asset-detail-ui.test.js | test | sim | test:ui | não | — |
| tests/v257-data-quality-remediation.test.js | test | sim | test:ui | não | — |
| tests/v258-portfolio-monitoring.test.js | test | sim | test:ui | não | — |
| tests/v259-historical-reconstruction-completeness.test.js | test | sim | test:performance | não | — |
| tests/v259-historical-reconstruction-ui.test.js | test | sim | test:ui, test:performance | não | — |
| tests/v260-asset-detail-intelligence-ui.test.js | test | sim | test:ui | não | — |
| tests/v262-legacy-fixed-income-diagnostics.test.js | test | não | test:modern | não | — |
| tests/v262-protected-offline-cache.test.js | test | sim | test:performance | não | market-data-network |
| tests/v271-history-auto-capture-sufficiency.test.js | test | não | — | não | — |
| tests/v273-reporting-ui-contract.test.js | test | não | — | não | — |
| tests/v274-accessibility-contract.test.js | test | sim | test | não | — |
| tests/v283-behavioral-runtime.test.js | test | não | — | não | — |
| tests/v283-legacy-source-guard.test.js | test | não | — | não | — |
| tests/v284-legacy-write-boundary.test.js | test | sim | test:ui | não | — |
| tests/v285-import-center-workflow.test.js | test | não | — | não | — |
| tests/v289-assets-analysis.test.js | test | não | — | sim | — |
| tests/v289-dashboard-hybrid.test.js | test | não | — | sim | — |
| tests/v289-goals-import.test.js | test | não | — | sim | — |
| tests/v289-income-performance.test.js | test | não | — | sim | — |
| tests/v289-reliability.test.js | test | não | — | sim | — |
| tests/v289-visual-fixtures.test.js | test | não | — | sim | external-url |
| tests/v289-visual-regression.test.js | test | não | test:visual-regression | sim | firebase, google-api |
| tests/v289-visual-shell.test.js | test | não | — | sim | — |
| tests/v296-xlsx-integration.test.js | test | não | test:import-xlsx | sim | firebase, google-api |
| tests/v296-xlsx-loader.test.js | test | não | — | não | — |
| tests/v311-auth-emulator.test.js | test | não | test:auth-emulator | sim | firebase, google-api, external-url |
| tests/v311-security-emulator.test.js | test | não | test:auth-emulator | não | google-api |
| tests/v317-financial-action-e2e.test.js | test | sim | test:functional-e2e | sim | — |
| tests/v320-wallet-retry.test.js | test | não | — | não | — |
| tests/v323-source-detector.test.js | test | não | — | não | — |
| tests/v324-backup-lifecycle.test.js | test | sim | test:v324-backup | não | — |
| tests/v327-manual-transaction-entry.test.js | test | não | — | não | — |
| tests/v330-brokerage-note-reconciliation.test.js | test | sim | test:v330 | não | firebase |
| tests/v330-browser-qa.test.js | test | não | test:v330:browser | sim | firebase, google-api |
| tests/v333-dividend-month-coverage.browser.test.js | test | não | test:visual-regression | sim | firebase, google-api |
| tests/v333-dividend-month-coverage.test.js | test | sim | test:finance | não | — |
| tests/v333-passive-income-coverage.test.js | test | sim | test:finance | não | — |
| tests/v345-sale-fees-validation.test.js | test | não | — | não | — |
| tests/v346-responsive-gap-matrix.test.js | test | não | test:visual-regression | não | firebase |
| tests/v348-dashboard-highlights.browser.test.js | test | não | — | sim | firebase |
| tests/v348-dashboard-highlights.test.js | test | não | — | não | — |
| tests/v349-income-state-contract.test.js | test | não | — | não | — |
| tests/v350-avg-price-audit.test.js | test | não | — | não | firebase |
| tests/v407-firebase-precheck.test.js | test | não | — | não | firebase |
| tests/v561-passive-income-mom.test.js | test | sim | test:ui | não | — |
| tests/v588-health-check.test.js | test | sim | test:ui | não | — |
| tests/v592-backup-verify.test.js | test | sim | test:ui | não | — |
| tests/v666-backup-missing.test.js | test | sim | test:ui | não | — |
| tests/v674-deploy-divergence.test.js | test | não | — | não | — |
| tests/v84-asset-detail.smoke.test.js | test | sim | test | sim | — |
| tests/v97-cloud-read-stabilization.test.js | test | não | — | não | — |
| tests/verify-recovery-tool.test.js | helper | não | — | não | — |
| tests/visual-master-parity-11.smoke.test.js | test | não | — | sim | — |
| tests/zero-cost-guards.test.js | test | sim | test:zero-cost-guards | não | — |

# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Changed
- Editing and scrolling are now significantly smoother: syntax highlighting is coalesced to one pass per animation frame, markdown preview rendering is debounced to 150 ms so rapid keystrokes no longer trigger a full document re-parse on every character, the toolbar blur effect is removed (it was composited on every scroll frame), and the release binary now uses LTO and single codegen-unit for better optimisation

### Fixed
- Confirm dialog (unsaved file warning) now renders correctly with a styled backdrop, centred card, and themed buttons; buttons now dismiss the dialog properly
- App viewport layout restored — toolbar, editor, and status bar now occupy the correct proportions (status bar was incorrectly claiming the main grow area)

# Daily meeting design refresh

Implements the approved visual direction: a compact branded header, centered
initials cards, a dark navy palette and an anchored control bar. Existing
microphone, Leave, End, join/retry and audio-playback recovery actions are retained.
Calling, connecting and member/guest departure screens share the visual treatment.
Mobile uses shorter visible button labels with the full accessible action names.
Participant cards scroll while controls remain visible.

This change adds no meeting features, provider requests, dependencies, database
migrations or environment variables. Existing authorization and audio lifecycle
logic remain in place. The migration closure report describes the earlier
functional delivery; this is a subsequent presentation update.

## Preview captures

These are local Chromium renderings of the actual presentation components with
static participant fixtures, not live media sessions:

- [Desktop, three participants](desktop-three.png)
- [Phone, three participants](phone-three.png)
- [Small phone, eight participants](small-phone-eight.png)
- [Desktop, one participant](desktop-one.png)
- [Phone, connecting](phone-connecting.png)
- [Desktop, eight participants](desktop-eight.png)

## Validation

- Existing affected call/meeting regression: **46/46 passed**, eight test files.
- Scoped ESLint and TypeScript checks passed; production build passed.
- [Six browser layout checks](visual-checks.json) passed: no horizontal overflow,
  visible toolbar, buttons at least 44 pixels tall and visible keyboard focus.
- One-, three- and eight-person layouts, long names, phone scrolling and
  connecting state inspected. Host-only End is absent in the guest fixture.
- No real calls, invitations, bookings or media joins were made for this refresh.

Raw runner output remains in the ignored `test-results/daily-design/` directory.
These results verify presentation and existing mocked interaction behavior; they
do not claim a new human audio session or measured call-speed improvement.

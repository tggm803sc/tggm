# TGG World Music Campaign — isolated development build

This uses the existing World engine and is not a release. The only entry is on the
same computer as a running local preview:

    http://127.0.0.1:41972/world.html?music-prototype=studio-808-story

The loopback gate has a dedicated **music campaign** save slot, separate from the
normal game and the two standalone drafts. Choose **Start a New Life** for the
first playthrough. Use **Continue** only in this campaign URL.

1. Start in Jordan's Chester bedroom with the original beat pad and notebook.
2. Accept Maya's invitation. Use the normal road/GPS and door to Studio 808.
3. Complete the silent Digital Mindset story and save the planning cue. Its time
   value is an illustrative placeholder, not a verified time in the song.
4. Close the session sheet. At the same desk, accept the newly available **Trippin’ ·
   Booth Check**. Test the input, route to headphones, call ready, and file the sheet.
5. Reopen this campaign URL and Continue to see both records.

No audio selection, lyrics, payouts added by the music chapters, music uploads,
real saves, PC install, public preview or publishing. The existing game's
non-music roles and road behavior remain separate. Trippin’ uses a title-level
reference and original screenplay/objectives; it is not a lyric adaptation yet.

## Source receipts

- Opening and bedroom: #838 at 7ae8492cc652f0cdfbd4f31c918726b44a3e2898, stacked on
  #720 at 2a4b0c7cfcb257f8a8695d99147adc6f859efea6.
- Trippin’ booth mission: #839 at 2496a2e4e6ff2d2455369ee396407d25ac8cf668,
  with only integration-specific gating and handoff changes.
- Studio 808 displays: exact two art source files from #841 at
  5718e3523665fee8e245d32f0f92a669bd7d2e2d; no private media.
- #840 remains the separate illustrated offline pilot, not a second World engine
  inside this build. Windows, physical Android and public delivery are out of scope.

## Local source check

From `world/` with the project dependencies available, run `npm run build` and
`npm run preview -- --host 127.0.0.1 --port 41972`. Do not bind this draft to
a public interface. The hosted acceptance runs on loopback inside the test runner.

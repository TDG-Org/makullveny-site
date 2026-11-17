/*
  THE GUEST ROOM'S CONFIG (room/, 2026-11-17) -- committed, like
  read/config.js, because GitHub Pages serves this branch as it is and no
  deploy step could fill it in.

  apiUrl is the ONE place room.js posts to: mak-room, a KEYLESS edge
  function deployed with verify_jwt off, exactly as mak-share is for read/.
  room.js sends it { verb, ...fields } for the six guest verbs of a Study
  Place (peek, join, state, react, leave, report) with a Content-Type header
  and nothing else -- no apikey, no Authorization. The function holds the
  service key server-side, limits each caller's address, and is the only
  thing that can reach the room's SQL (granted to service_role alone; the
  app repo's supabase/functions/mak-room and
  supabase/migrations/20261117120000_mak_study_places.sql).

  The address is not a secret -- it is in every request the visitor's own
  browser makes -- and room.js refuses any origin outside its
  ALLOWED_API_ORIGINS and any path but this one, the same one origin read/,
  u/, g/ and team/ pin.

  THERE IS NO KEY FIELD HERE AND THERE NEVER WILL BE. This repository holds
  no key of any kind; tests/room-page.test.js fails if this object grows
  one, or if a request ever carries an apikey or Authorization header.

  Until mak-room is deployed, Supabase answers 404 for this path and the
  page shows "This room is not open any more."
*/
window.MAKULLVENY_ROOM_CONFIG = {
  apiUrl: "https://ddbksawvchsauiuiwvrl.supabase.co/functions/v1/mak-room"
};

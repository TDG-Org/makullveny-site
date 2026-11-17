/*
  THE GUEST ROOM'S CONFIG (room/, 2026-11-16) -- committed, like
  read/config.js, because GitHub Pages serves this branch as it is and no
  deploy step could fill it in.

  rpcUrl is the ONE place room.js posts to: the six guest verbs of a Study
  Place (mak_place_link_peek, mak_place_guest_join / _state / _react /
  _leave / _report), PostgREST functions granted to `anon` in the app repo's
  supabase/migrations/20261117120000_mak_study_places.sql. It is not a
  secret -- it is the address in every request the visitor's own browser
  makes -- and room.js refuses any origin outside its ALLOWED_API_ORIGINS,
  the same one origin read/, u/, g/ and team/ pin.

  publishableKey IS EMPTY, AND THE PAGE IS NOT LIVE UNTIL THAT IS DECIDED.
  Every other page here talks to an edge function deployed with verify_jwt
  off, so this repository has never held a key of any kind (read/config.js,
  .gitignore and tests/reader-hardening.test.js all say so). A PostgREST rpc
  is different: Supabase's gateway refuses it without an `apikey` header.
  room.js sends the header only `if (publishableKey)`, exactly as
  read/read.js does. With it empty the gateway answers 401 and the page
  shows "This room is not open any more." -- friendly, and not working.
  Two ways to open it, and the choice is the owner's:
    1. put the project's PUBLISHABLE key here (public by design; the app
       ships the same one) -- the first key this repo would hold; or
    2. front the six verbs with an edge function (verify_jwt off, as
       mak-share is) and point rpcUrl's replacement at it.
  NEVER a service-role key, never a user token.
*/
window.MAKULLVENY_ROOM_CONFIG = {
  rpcUrl: "https://ddbksawvchsauiuiwvrl.supabase.co/rest/v1/rpc/",
  publishableKey: ""
};

/*
  WHAT'S NEW — the data. Kept separate from updates.js so a future release only
  ever needs a new entry pushed onto this array, never a change to the
  rendering code. Public-safe on purpose: no internal file names, no security
  detail, no cost or infrastructure numbers — just what changed for a student
  using the app. Newest first.

  An entry with platform: "iphone" is an iPhone release (App Store). It is
  listed by its date like every other entry, but the version the pages print
  as the latest, and the "Current" tag, belong to the newest DESKTOP entry:
  the iPhone and the desktop app keep their own version numbers.
*/
window.MAKULLVENY_UPDATES = [
  {
    // The iPhone and iPad release of 2026-12-31's build, live on the App Store
    // on 2027-01-01. Its words are the App Store's own "What's New".
    version: "2.875.8",
    date: "2027-01-01",
    platform: "iphone",
    highlights: [
      "Made for iPad too: every page uses the whole screen. For iOS and iPadOS 16.4 and newer.",
      "Study Guides: add your notes and your pet makes short lessons, flashcards and a quiz. Your first one is free.",
      "Ask your pet about your classes, and let it add an assignment or a reminder for you (Lantern).",
      "Left a team Lock In? Home, Friends and the Lock In screen each show the way back in.",
      "Big Teams: a leader can bring a whole club or group onto one team with one code.",
      "Invite with a guest link: someone without the app can join your team's Lock In from a browser."
    ],
    links: [{ label: "Get it on the App Store", href: "https://apps.apple.com/app/id6822058954" }]
  },
  {
    // The desktop release of 2026-12-31 (GitHub releases, v2.875.8). Its words
    // are the app's own What's New for that build ("Meet your AI study pet",
    // src/whatsNewContent.js 2.766.0), the part about the iPhone left out.
    version: "2.875.8",
    date: "2026-12-31",
    highlights: [
      "Meet your AI study pet: ask what is due, what to do first, or about any of your classes.",
      "Throw in every syllabus, screenshots too. Your classes and due dates fill in by themselves.",
      "Take a photo of your notes and get a Study Guide with cards and a quiz.",
      "Quiz your Study Team together, and share your Study Guides with them.",
      "Selah is smoother, and the whole app speaks English or Spanish."
    ]
  },
  {
    // The desktop release of 2026-12-09 (GitHub releases, v2.450.15). Its
    // words are the app's own What's New for that build ("Wrap up your week,
    // together", src/whatsNewContent.js at v2.450.15), the iPhone-only line left out.
    version: "2.450.15",
    date: "2026-12-09",
    highlights: [
      "Week Wrap: look back on your week, clear what is left, and plan the next one.",
      "A bud grows by your candle while you Lock In, and flowers now grow for your classes, your Study Team and your term.",
      "Study together: find a free hour with your friends or your Study Team, and book it.",
      "Lock In for life too: Reading, Project, Chores and Workout. Weekends get a calmer desk.",
      "Clearer, calmer notifications, and a Back button where you need one."
    ]
  },
  {
    version: "2.331.0",
    date: "2026-11-19",
    platform: "iphone",
    highlights: [
      "Makullveny is on iPhone. It is free on the App Store, for iOS 15 and newer.",
      "Today, Classes, Lock In, Selah and Friends, one tap apart. Bring your classes in with one link from Canvas, Blackboard, Google Classroom or whatever your school uses.",
      "A Lock In keeps going with the app closed: its time and a Finish button stay on the Lock Screen and in the Dynamic Island. A gear beside Big timer changes the settings for this Lock In.",
      "Five Home Screen widgets to pick from: Makullveny, Ready Desk, Classes, Friends and Selah (iOS 17 and newer).",
      "Sign in with the same account as on your computer: your friends and Study Teams are there, and with the Cloud Backpack on, your class list and your Selah island come too.",
      "Flashcards in Study Hall, the four free rooms, and the Theme Market, where Candle, Lantern and rooms are bought through the App Store."
    ],
    links: [{ label: "Get it on the App Store", href: "https://apps.apple.com/app/id6822058954" }]
  },
  {
    version: "2.328.4",
    date: "2026-11-16",
    highlights: [
      "Study Hour: book a regular Lock In time and share it with friends. They see it on Home and on your profile, and join in one tap.",
      "Lock in together: friends in the same Lock In show as one group, you can join a friend's open Lock In in one press, and everyone in a shared Lock In sees who is there.",
      "Study Teams plan Gatherings with reminders, show a live Team Lock In at a glance, and say how old the team is and how long each member has been in it.",
      "Every Lock In of 30 minutes or more plants a flower in Selah. Flowers placed side by side glow, and Lantern can grow rare glowing ones.",
      "Selah follows the real seasons and holidays (snow in winter, a pumpkin patch at harvest, a Christmas tree in December), and you can visit a friend's island and send a villager to tend their garden.",
      "The end of a Lock In starts with the goal you set at the start, and adds a friendly race with your friends this week.",
      "Everyone has a face: pick your avatar when you sign up, and friends show theirs everywhere instead of a letter.",
      "Make Today yours with see-through cards and brighter theme lights, a Ready Desk that helps even before you link a calendar, and smaller, faster desktop updates."
    ]
  },
  {
    version: "2.201.3",
    date: "2026-10-27",
    highlights: [
      "Slide to Lock In: drag the new “Lock in →” slider to start, and pause one Lock In to start another, then pick the first back up later.",
      "Lock in with friends: see who is studying with you right on your Ready Desk, get a heads-up when a friend joins, and send a cheer.",
      "Friend profiles show their week and the free time you share, and your own profile can show your school and your major. Study Teams now count full Lock Ins, your longest session together and your top member.",
      "Make the dashboard yours: choose what sits on top — Ready, Classes or Calendar — pick a style for Classes (list, cards or compact), and add weekly study blocks to your week.",
      "Selah keeps growing: meadows that bloom into coins, quests, villagers who head out on expeditions, diamonds in your garden, gifts as you level up, and a weekly podium.",
      "Desktop notifications for new updates, achievements and friends, and Makullveny goes easier on your battery when your laptop is low on power.",
      "The Mac app is now signed and checked by Apple, so it opens like any other app — no more trip to Privacy & Security."
    ]
  },
  {
    version: "2.106.5",
    date: "2026-09-27",
    highlights: [
      "Friends get profiles: a big avatar, where they are right now, their shared week, a note only you can see — and a wave, once every 15 minutes.",
      "Make a public profile link that shows friends with no app your classes, bio and achievements — you pick which.",
      "Share your classes as a picture: a list, a timetable or cards, in your theme's colours.",
      "Selah welcomes a new island with a short first-steps guide and five diamonds to start."
    ]
  },
  {
    version: "2.100.0",
    date: "2026-09-27",
    highlights: [
      "Selah feels alive: villagers walk and sit around the grounds, fireflies drift round the Tree of Life, and everything casts a proper shadow.",
      "Friend cards wear each friend's own theme, with a Requests tab and private nicknames."
    ]
  },
  {
    version: "2.87.0",
    date: "2026-09-26",
    highlights: [
      "Share your classes or a whole month of your calendar as a clean picture — copy it or save it as a PNG.",
      "The Study Hall board is much faster, and Selah has a History panel of your focus sessions."
    ]
  },
  {
    version: "2.78.0",
    date: "2026-09-26",
    highlights: [
      "Friends arrive: add TDG friends by @username and see who is in class and who is free.",
      "A new Lock In sheet with big length tiles and a recommended length that leaves time to walk to your next class.",
      "Classes gets its own app beside Study Hall, and search moves into the top bar (Ctrl+F)."
    ]
  },
  {
    version: "2.57.0",
    date: "2026-09-25",
    highlights: [
      "Lock In's small study window: a big candle countdown, quick notes, the radio and your next class, beside your work.",
      "All assignments gets a Select mode — mark several done, move them or set a date in one go."
    ]
  },
  {
    version: "2.49.0",
    date: "2026-09-24",
    highlights: [
      "On The Rock joins the Theme Market as the sixth Candle room — a sunset seen from a quiet tent.",
      "Selah's library is redrawn stage by stage, and the ground outside your plot greys while you build."
    ]
  },
  {
    version: "2.39.0",
    date: "2026-09-23",
    highlights: [
      "Library Desk paper is a true Letter page with 1-inch margins and an indent ruler.",
      "All assignments gets a filter sidebar, and the Theme Market is rebuilt."
    ]
  },
  {
    version: "2.2.0",
    date: "2026-09-21",
    highlights: [
      "A new dashboard: the Ready Desk and your focus candle in one card, and Your Study Rhythm to see the weeks you are really having."
    ]
  },
  {
    version: "2.0.0",
    date: "2026-09-18",
    highlights: [
      "Makullveny 2.0 — the second big version: Selah: Study Grounds, the Theme Market and optional TDG accounts, in one free download for Windows, macOS and Linux."
    ]
  },
  {
    version: "1.155.0",
    date: "2026-09-06",
    highlights: [
      "Behind-the-scenes reliability work on the app's own testing harness — nothing you'll see, but it means changes ship with more confidence."
    ]
  },
  {
    version: "1.153.0",
    date: "2026-09-05",
    highlights: [
      "Early groundwork for the Cloud Backpack and public sharing links — the pieces that will let you back up your library and share a page or a blueprint with a link, once the service is turned on.",
      "A polish pass across the dashboard, navbar, Selah, and the paper editor."
    ]
  },
  {
    version: "1.152.0",
    date: "2026-09-04",
    highlights: [
      "The checkout return page and two new tiers, laying groundwork for optional paid extras alongside the free app."
    ]
  },
  {
    version: "1.150.0",
    date: "2026-09-03",
    highlights: [
      "Selah: Study Grounds — the cozy reward world at the edge of the desk — got another round of polish: a rounder island, a calmer ground, and steadier tests behind it."
    ]
  },
  {
    version: "1.148.0",
    date: "2026-09-02",
    highlights: [
      "A real page to come back to, plus two tiers off the shelf.",
      "Settings became easier to scan, and Selah kept getting quieter, calmer touches."
    ]
  },
  {
    version: "1.147.0",
    date: "2026-09-01",
    highlights: [
      "The Today grid on the dashboard was rebuilt to match the app's own design source exactly, so spacing and proportions are consistent everywhere.",
      "A first look at the Developer console for account and product support."
    ]
  },
  {
    version: "1.145.0",
    date: "2026-08-30",
    highlights: [
      "The dashboard's Today grid shipped end to end: Ready Desk, Focus, Calendar, Courses, Due, Quick Shelf, and Selah, all on one screen.",
      "Radio pop-out got a real visualizer."
    ]
  }
];

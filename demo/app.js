(() => {
  const {
    TEAMS,
    TEACHERS,
    MEMBERS,
    EVENTS,
    INITIAL_ISSUES,
    INITIAL_PRAISES,
    INTAKE_STAFF_TOKEN = "2627",
    SCHOOL_HOLIDAYS_2627 = [],
    TMCSS_VENUES = [],
    EVENT_PRESETS = [],
    DEBRIEF_QUICK_CHIPS = [],
    DEMO_NOTICE_SAMPLE = "",
    SEED_PENDING_REQUESTS = []
  } = window.CA_DATA;
  const I18N = window.CA_I18N;
  const EXPORTS = window.CA_EXPORTS;
  const V28 = window.CA_V28;
  const t = (key, vars) => (I18N ? I18N.t(key, vars) : key);

  function parseUrlIntakeRoute() {
    if (typeof window === "undefined") return { isApply: false, token: "" };
    const path = String(window.location.pathname || "");
    const search = new URLSearchParams(window.location.search || "");
    const hash = String(window.location.hash || "");
    const hashQuery = hash.includes("?") ? new URLSearchParams(hash.slice(hash.indexOf("?") + 1)) : new URLSearchParams("");
    const isApply = /\/apply\/?$/.test(path) || search.get("route") === "apply" || search.has("apply") || /^#\/?apply(\b|\?|$)/.test(hash);
    const token = search.get("staff") || hashQuery.get("staff") || "";
    return { isApply, token };
  }
  const initialRoute = parseUrlIntakeRoute();

  const state = {
    persona: "teacher", // teacher | host | lead | colead | member
    coLeadIdentity: "3C01",
    hostTeacherCode: "SMK",
    routeMode: initialRoute.isApply ? "apply" : "app", // app | apply
    applyToken: initialRoute.token || "",
    screen: "home", // home | event | brief | duty | awardees | guests | script | shifts | card | review | members | notices | event-editor | help | intake | pending-review
    selectedEventId: "ev-assembly-1123",
    selectedPendingId: "",
    infoDayShiftId: "sat-am",
    selectedCardZoneId: "id-sat-am-1",

    // v2.8 System-First Intake & Pending Queue State
    pendingRequests: JSON.parse(JSON.stringify(SEED_PENDING_REQUESTS)),
    intakeDraft: initialRoute.isApply && V28 ? V28.createIntakeDraft({ isTeacher: false, isHost: false }) : null,
    intakeInitialJson: "",
    intakeReceipt: null,
    intakePulseFields: [],
    pendingReviewDraft: null,

    // Backend Zero-Drift Clock & Interactive Touchpoints (H1-H6)
    clockPreset: "before", // before | roll-call | escalation | after
    backendReady: false,
    revealedCreds: {}, // { [code]: { password, expiresAt } }
    dismissedGateKey: "",
    pendingHandoverCard: null,

    // v2.7 State: Recently Deleted, Snapshots, Help Search, Applications Sheet, Lessons, To Place
    deletedEvents: [],
    showDeleted: false,
    eventSnapshots: {},
    helpSearch: "",
    // PWA Push Notification Prototype State
    pushEnabled: false,
    pushPlatform: (typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent || "")) ? "ios" : "other",
    pushBanner: null,
    intakeToken: INTAKE_STAFF_TOKEN,
    memberPickerTarget: null,
    appsSheetUrl: "",
    appsSyncedCount: 0,
    dismissedLessons: {}, // { [eventId + ":" + issueId]: true }
    appliedLessons: {},   // { [eventId + ":" + issueId]: true }
    toPlaceStudents: [],  // imported CSV students awaiting team assignment

    // Unified 2-View Debrief State
    debriefTab: "my", // my | recognitions
    debriefStep: 1, // 1 | 2 (for Co-Lead & Chair guided atomic debrief)
    debriefReturnScreen: "event",

    // Explicit Structural Edit Mode & Dirty-Draft Tracking
    editMode: null, // null | "brief" | "duty" | "awardees" | "guests" | "script" | "shifts" | "card" | "notices" | "members"
    draft: null,
    draftInitialJson: "",
    eventEditor: null,
    editorInitialJson: "",
    returnScreen: "event",

    homeSearch: "",
    memberSearch: "",
    teamFilter: "AllPeople",
    memberFilters: { level: "all", gender: "all", exp: "all", role: "all", sort: "default" },
    smartFilterCtx: null,

    // Focused <dialog> Sheets & Lightweight Back Stack
    modal: null,
    sheetStack: [],
    attendanceTarget: null,

    // 1-Tap Instant Copy Feedback (~2s tick state)
    copiedKey: "",
    copiedTimer: null,

    checkout: {
      growth: ["Communication"],
      hasIssue: false,
      blocker: "",
      nomineeId: "",
      praiseTag: "Quick Thinking"
    },

    closeout: { keep: "", fix: "" },

    teachers: JSON.parse(JSON.stringify(TEACHERS)),
    events: JSON.parse(JSON.stringify(EVENTS)),
    members: JSON.parse(JSON.stringify(MEMBERS)),
    issues: JSON.parse(JSON.stringify(INITIAL_ISSUES)),
    praises: JSON.parse(JSON.stringify(INITIAL_PRAISES)),

    toastTimer: null,
    lastUndo: null,
    lastPopoverTriggers: {}
  };

  // Global Small-Count Suppression Law (#C2): never show visual list counts < 20
  const showCount = (n) => Number(n) >= 20;

  // Immutable fallback map for defensive avatar resolution (#B12)
  const SEED_MEMBERS_BY_ID = new Map(MEMBERS.map((m) => [m.id, m]));
  const SEED_TEACHERS_BY_CODE = new Map(TEACHERS.map((tc) => [tc.code, tc]));

  // Pure fill-based icons (zero SVG strokes, zero hamburger ≡ icons, zero shield icons)
  const ICONS = {
    back: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M12.78 4.22a.75.75 0 0 1 0 1.06L8.06 10l4.72 4.72a.75.75 0 1 1-1.06 1.06l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 0 1 1.06 0Z"/></svg>`,
    chevronRight: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M9.72 4.22a.75.75 0 0 1 1.06 0l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 1 1-1.06-1.06L14.44 10 9.72 5.28a.75.75 0 0 1 0-1.06Z"/></svg>`,
    chevronDown: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M4.22 7.22a.75.75 0 0 1 1.06 0L10 11.94l4.72-4.72a.75.75 0 1 1 1.06 1.06l-5.25 5.25a.75.75 0 0 1-1.06 0L4.22 8.28a.75.75 0 0 1 0-1.06Z"/></svg>`,
    chevronUpDown: `<svg class="icon popup-chevron" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 3.5a.75.75 0 0 1 .53.22l3.25 3.25a.75.75 0 1 1-1.06 1.06L10 5.31 7.28 8.03a.75.75 0 0 1-1.06-1.06l3.25-3.25A.75.75 0 0 1 10 3.5Zm0 13a.75.75 0 0 1-.53-.22l-3.25-3.25a.75.75 0 1 1 1.06-1.06L10 14.69l2.72-2.72a.75.75 0 1 1 1.06 1.06l-3.25 3.25a.75.75 0 0 1-.53.22Z"/></svg>`,
    more: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4.5" cy="10" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="15.5" cy="10" r="1.5"/></svg>`,
    edit: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M13.59 3.59a2 2 0 0 1 2.82 2.82l-8.5 8.5a1 1 0 0 1-.45.26l-3.2.8a.75.75 0 0 1-.91-.91l.8-3.2a1 1 0 0 1 .26-.45l8.5-8.5-.68-.68.68.68.68-.68Zm1.76 1.06a.5.5 0 0 0-.7 0L6.4 12.9l-.48 1.9 1.9-.48 8.25-8.25a.5.5 0 0 0 0-.7l-.72-.72Z"/></svg>`,
    plus: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 3.75a.75.75 0 0 1 .75.75v4.75h4.75a.75.75 0 0 1 0 1.5h-4.75v4.75a.75.75 0 0 1-1.5 0v-4.75H4.5a.75.75 0 0 1 0-1.5h4.75V4.5a.75.75 0 0 1 .75-.75Z"/></svg>`,
    trash: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M7.5 3A1.5 1.5 0 0 0 6 4.5V5H3.75a.75.75 0 0 0 0 1.5h.6l.65 9.1A2 2 0 0 0 7 17.5h6a2 2 0 0 0 2-1.9l.65-9.1h.6a.75.75 0 0 0 0-1.5H14v-.5A1.5 1.5 0 0 0 12.5 3h-5Zm5 2h-5v-.5h5V5ZM8.5 8.5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5a.75.75 0 0 1 .75-.75Zm3 0a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5a.75.75 0 0 1 .75-.75Z"/></svg>`,
    search: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M8.5 3a5.5 5.5 0 1 0 3.47 9.77l3.63 3.63a1 1 0 0 0 1.41-1.41l-3.63-3.63A5.5 5.5 0 0 0 8.5 3ZM5 8.5a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0Z"/></svg>`,
    calendar: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.5 2.5a.75.75 0 0 1 .75.75V4h5.5v-.75a.75.75 0 0 1 1.5 0V4h1A1.75 1.75 0 0 1 17 5.75v9.5A1.75 1.75 0 0 1 15.25 17H4.75A1.75 1.75 0 0 1 3 15.25v-9.5A1.75 1.75 0 0 1 4.75 4h1v-.75a.75.75 0 0 1 .75-.75ZM4.5 8v7.25c0 .14.11.25.25.25h10.5a.25.25 0 0 0 .25-.25V8h-11Z"/></svg>`,
    clock: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" aria-hidden="true"><path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm.75 4a.75.75 0 0 0-1.5 0v4.25c0 .27.14.52.37.65l2.75 1.65a.75.75 0 0 0 .76-1.3l-2.38-1.43V6Z"/></svg>`,
    pin: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" aria-hidden="true"><path d="M10 2a6 6 0 0 0-6 6c0 4.25 4.86 9.18 5.47 9.77a.75.75 0 0 0 1.06 0C11.14 17.18 16 12.25 16 8a6 6 0 0 0-6-6Zm0 8.25a2.25 2.25 0 1 1 0-4.5 2.25 2.25 0 0 1 0 4.5Z"/></svg>`,
    people: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M7.5 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6.5 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM2 15.25C2 12.9 4.46 11 7.5 11s5.5 1.9 5.5 4.25v.75H2v-.75Zm12.44.75H18v-.5c0-1.78-1.58-3.27-3.75-3.47.46.78.75 1.68.75 2.72v1.25h-.56Z"/></svg>`,
    flag: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5 2.75a.75.75 0 0 1 .75.75v.5h9.5a.75.75 0 0 1 .6 1.2L14 7.75l1.85 2.55a.75.75 0 0 1-.6 1.2h-9.5v5.75a.75.75 0 0 1-1.5 0V3.5A.75.75 0 0 1 5 2.75Z"/></svg>`,
    mic: `<svg class="icon team-icon-mc" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2a3 3 0 0 0-3 3v4a3 3 0 1 0 6 0V5a3 3 0 0 0-3-3ZM5.25 9a.75.75 0 0 0-1.5 0 6.25 6.25 0 0 0 5.5 6.2V17H7.5a.75.75 0 0 0 0 1.5h5a.75.75 0 0 0 0-1.5h-1.75v-1.8A6.25 6.25 0 0 0 16.25 9a.75.75 0 0 0-1.5 0 4.75 4.75 0 1 1-9.5 0Z"/></svg>`,
    stage: `<svg class="icon team-icon-bs" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h11A1.5 1.5 0 0 1 17 4.5v11a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15.5v-11Zm2.5 1v9h9v-9h-9ZM7 8h6v4H7V8Z"/></svg>`,
    hand: `<svg class="icon team-icon-rc" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M9.5 2.5a1 1 0 0 1 2 0v6h.75V4a1 1 0 1 1 2 0v5.5h.75V6.25a1 1 0 1 1 2 0v6.25a5.5 5.5 0 0 1-11 0v-3a1 1 0 1 1 2 0V11h.75V3.5a1 1 0 0 1 2 0v5h-.25v-6Z"/></svg>`,
    doc: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5.5 2A1.5 1.5 0 0 0 4 3.5v13A1.5 1.5 0 0 0 5.5 18h9a1.5 1.5 0 0 0 1.5-1.5V6.62a1.5 1.5 0 0 0-.44-1.06l-3.12-3.12A1.5 1.5 0 0 0 11.38 2H5.5ZM7 9.25a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 0 1.5h-4.5A.75.75 0 0 1 7 9.25Zm0 3.5a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1-.75-.75Z"/></svg>`,
    list: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M4 5.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm2.75-.75a.75.75 0 0 0 0 1.5h10.5a.75.75 0 0 0 0-1.5H6.75ZM4 10a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm2.75-.75a.75.75 0 0 0 0 1.5h10.5a.75.75 0 0 0 0-1.5H6.75ZM4 14.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm2.75-.75a.75.75 0 0 0 0 1.5h10.5a.75.75 0 0 0 0-1.5H6.75Z"/></svg>`,
    card: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M3.75 4A1.75 1.75 0 0 0 2 5.75v8.5C2 15.22 2.78 16 3.75 16h12.5c.97 0 1.75-.78 1.75-1.75v-8.5C18 4.78 17.22 4 16.25 4H3.75ZM5 8.5a1 1 0 0 1 1-1h3a1 1 0 1 1 0 2H6a1 1 0 0 1-1-1Zm0 3.5a1 1 0 0 1 1-1h8a1 1 0 1 1 0 2H6a1 1 0 0 1-1-1Z"/></svg>`,
    star: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2.5l2.32 4.7 5.18.75-3.75 3.66.89 5.16L10 14.33 5.36 16.77l.89-5.16L2.5 7.95l5.18-.75L10 2.5Z"/></svg>`,
    check: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M16.7 5.29a1 1 0 0 1 .01 1.41l-7.5 7.5a1 1 0 0 1-1.42 0l-3.5-3.5a1 1 0 1 1 1.42-1.42L8.5 12.08l6.79-6.79a1 1 0 0 1 1.41 0Z"/></svg>`,
    close: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z"/></svg>`,
    copy: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.5 2A1.5 1.5 0 0 0 5 3.5V5h1.5V3.5h8v9H13V14h1.5A1.5 1.5 0 0 0 16 12.5v-9A1.5 1.5 0 0 0 14.5 2h-8ZM3.5 6A1.5 1.5 0 0 0 2 7.5v9A1.5 1.5 0 0 0 3.5 18h8a1.5 1.5 0 0 0 1.5-1.5v-9A1.5 1.5 0 0 0 11.5 6h-8Z"/></svg>`,
    download: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2a1 1 0 0 1 1 1v7.59l2.3-2.3a1 1 0 1 1 1.4 1.42l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.42L9 10.59V3a1 1 0 0 1 1-1ZM4 15a1 1 0 1 1 0-2h12a1 1 0 1 1 0 2H4Z"/></svg>`,
    externalLink: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5.75 4.5a.75.75 0 0 1 .75-.75h9a.75.75 0 0 1 .75.75v9a.75.75 0 0 1-1.5 0V6.31l-9.22 9.22a.75.75 0 1 1-1.06-1.06l9.22-9.22H6.5a.75.75 0 0 1-.75-.75Z"/></svg>`,
    globe: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" aria-hidden="true"><path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM4.18 7.5h2.48c.26-1.48.78-2.75 1.48-3.64A6.53 6.53 0 0 0 4.18 7.5Zm-.62 1.5a6.55 6.55 0 0 0 0 2h2.87a13.6 13.6 0 0 1 0-2H3.56Zm.62 3.5a6.53 6.53 0 0 0 3.96 3.64c-.7-.89-1.22-2.16-1.48-3.64H4.18ZM10 3.54c-.82.65-1.54 2.13-1.83 3.96h3.66C11.54 5.67 10.82 4.19 10 3.54ZM8.04 9a12.1 12.1 0 0 0 0 2h3.92a12.1 12.1 0 0 0 0-2H8.04Zm.13 3.5c.29 1.83 1.01 3.31 1.83 3.96.82-.65 1.54-2.13 1.83-3.96H8.17Zm3.69 3.64a6.53 6.53 0 0 0 3.96-3.64h-2.48c-.26 1.48-.78 2.75-1.48 3.64Zm4.58-5.14a6.55 6.55 0 0 0 0-2h-2.87a13.6 13.6 0 0 1 0 2h2.87Zm-.62-3.5a6.53 6.53 0 0 0-3.96-3.64c.7.89 1.22 2.16 1.48 3.64h2.48Z"/></svg>`,
    help: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 12.25a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Zm1.14-4.18c-.32.22-.39.37-.39.83a.75.75 0 0 1-1.5 0c0-1.08.45-1.66 1.05-2.07.47-.32.7-.57.7-1.08a1 1 0 1 0-2 0 .75.75 0 0 1-1.5 0 2.5 2.5 0 1 1 5 0c0 1.1-.55 1.78-1.36 2.32Z"/></svg>`,
    eye: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 4.5C5.9 4.5 2.73 7.11 1.66 10c1.07 2.89 4.24 5.5 8.34 5.5s7.27-2.61 8.34-5.5C17.27 7.11 14.1 4.5 10 4.5Zm0 8.5a3 3 0 1 1 0-6 3 3 0 0 1 0 6Zm0-4.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"/></svg>`,
    eyeOff: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M3.28 2.22a.75.75 0 0 0-1.06 1.06l14.5 14.5a.75.75 0 1 0 1.06-1.06l-2.1-2.1A9.25 9.25 0 0 0 18.34 10C17.27 7.11 14.1 4.5 10 4.5c-1.45 0-2.79.33-3.96.9L3.28 2.22ZM7.4 6.34l1.36 1.36a3 3 0 0 1 3.54 3.54l1.36 1.36A4.5 4.5 0 0 0 7.4 6.34ZM1.66 10c.65 1.75 1.98 3.33 3.74 4.35a8.9 8.9 0 0 0 4.6 1.15c1.1 0 2.15-.19 3.1-.54l-1.53-1.53A3 3 0 0 1 6.57 8.43L4.45 6.31C3.15 7.26 2.18 8.56 1.66 10Z"/></svg>`,
    sheet: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M4.5 3A1.5 1.5 0 0 0 3 4.5v11A1.5 1.5 0 0 0 4.5 17h11a1.5 1.5 0 0 0 1.5-1.5v-11A1.5 1.5 0 0 0 15.5 3h-11ZM4.5 7h3.75v3.25H4.5V7Zm5.25 0h5.75v3.25H9.75V7ZM4.5 11.75h3.75v3.75H4.5v-3.75Zm5.25 0h5.75v3.75H9.75v-3.75Z"/></svg>`,
    notice: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M3 5.25A2.25 2.25 0 0 1 5.25 3h9.5A2.25 2.25 0 0 1 17 5.25v6.5A2.25 2.25 0 0 1 14.75 14H8.62l-3.36 2.8A.75.75 0 0 1 4 16.22V14h-.25A2.25 2.25 0 0 1 3 13.25v-8Z"/></svg>`,
    deferred: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M4.5 13.5a.75.75 0 0 1-.75-.75c0-3.3 2.57-5.97 5.84-6.23l.16-.02h3.44l-1.72-1.72a.75.75 0 1 1 1.06-1.06l3 3a.75.75 0 0 1 0 1.06l-3 3a.75.75 0 1 1-1.06-1.06L13.19 8H9.75a4.75 4.75 0 0 0-4.5 4.75.75.75 0 0 1-.75.75Z"/></svg>`,
    repeat: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M4.5 7.5A3.5 3.5 0 0 1 8 4h5.19l-1.47-1.47a.75.75 0 1 1 1.06-1.06l2.75 2.75a.75.75 0 0 1 0 1.06l-2.75 2.75a.75.75 0 1 1-1.06-1.06L13.19 5.5H8a2 2 0 0 0-2 2v1a.75.75 0 0 1-1.5 0v-1Zm11 5A3.5 3.5 0 0 1 12 16H6.81l1.47 1.47a.75.75 0 1 1-1.06 1.06l-2.75-2.75a.75.75 0 0 1 0-1.06l2.75-2.75a.75.75 0 1 1 1.06 1.06L6.81 14.5H12a2 2 0 0 0 2-2v-1a.75.75 0 0 1 1.5 0v1Z"/></svg>`,
    leave: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M4.75 10a.75.75 0 0 1 .75-.75h9a.75.75 0 0 1 0 1.5h-9a.75.75 0 0 1-.75-.75Z"/></svg>`,
    swap: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M13.28 3.22a.75.75 0 0 1 1.06 0l2.75 2.75a.75.75 0 0 1 0 1.06l-2.75 2.75a.75.75 0 1 1-1.06-1.06l1.47-1.47H4.75a.75.75 0 0 1 0-1.5h10l-1.47-1.47a.75.75 0 0 1 0-1.06Zm-6.56 7a.75.75 0 0 1 0 1.06L5.25 12.75h10a.75.75 0 0 1 0 1.5h-10l1.47 1.47a.75.75 0 1 1-1.06 1.06l-2.75-2.75a.75.75 0 0 1 0-1.06l2.75-2.75a.75.75 0 0 1 1.06 0Z"/></svg>`,
    key: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M12.5 3a4.5 4.5 0 0 0-4.29 5.84L3.22 13.83a.75.75 0 0 0-.22.53V16.5c0 .41.34.75.75.75h2.14a.75.75 0 0 0 .53-.22l.83-.83v-1.45h1.5v-1.5h1.45l1.01-1.01A4.5 4.5 0 1 0 12.5 3Zm1 3.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/></svg>`,
    refresh: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 3.5a6.5 6.5 0 0 0-6.15 4.4.75.75 0 1 1-1.42-.48A8 8 0 0 1 16 5.05V3.75a.75.75 0 0 1 1.5 0v3.5a.75.75 0 0 1-.75.75h-3.5a.75.75 0 0 1 0-1.5h1.68A6.5 6.5 0 0 0 10 3.5Zm6.15 8.6a.75.75 0 0 1 .42.98A8 8 0 0 1 4 14.95v1.3a.75.75 0 0 1-1.5 0v-3.5a.75.75 0 0 1 .75-.75h3.5a.75.75 0 0 1 0 1.5H5.07A6.5 6.5 0 0 0 15.17 12.52a.75.75 0 0 1 .98-.42Z"/></svg>`,
    arrowRight: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M11.22 4.72a.75.75 0 0 1 1.06 0l4.5 4.5a.75.75 0 0 1 0 1.06l-4.5 4.5a.75.75 0 1 1-1.06-1.06l3.22-3.22H3.75a.75.75 0 0 1 0-1.5h10.69l-3.22-3.22a.75.75 0 0 1 0-1.06Z"/></svg>`,
    spark: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2.5a.75.75 0 0 1 .7.48l1.64 4.38 4.38 1.64a.75.75 0 0 1 0 1.4l-4.38 1.64-1.64 4.38a.75.75 0 0 1-1.4 0l-1.64-4.38-4.38-1.64a.75.75 0 0 1 0-1.4l4.38-1.64 1.64-4.38A.75.75 0 0 1 10 2.5Z"/></svg>`,
    history: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 3a7 7 0 1 1-6.52 9.56.75.75 0 1 1 1.4-.54A5.5 5.5 0 1 0 5.5 6.82H7a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 7.57V4.32a.75.75 0 0 1 1.5 0v1.34A7 7 0 0 1 10 3Zm.75 3.5a.75.75 0 0 0-1.5 0v3.75c0 .25.12.48.32.62l2.5 1.75a.75.75 0 0 0 .86-1.24l-2.18-1.52V6.5Z"/></svg>`,
    info: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 3.75a1 1 0 1 1 0 2 1 1 0 0 1 0-2Zm-.75 3.5a.75.75 0 0 1 1.5 0v4.25a.75.75 0 0 1-1.5 0V9.25Z"/></svg>`,
    bolt: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M11.3 2.3a.75.75 0 0 1 .45.69V8h4a.75.75 0 0 1 .6 1.2l-6.5 8.5a.75.75 0 0 1-1.35-.45V12h-4a.75.75 0 0 1-.6-1.2l6.5-8.5a.75.75 0 0 1 .9-.25Z"/></svg>`,
    puzzle: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M8.5 2.5a2 2 0 0 1 3.74 1H15a1.5 1.5 0 0 1 1.5 1.5v2.76a2 2 0 1 1 0 3.48V15a1.5 1.5 0 0 1-1.5 1.5h-3.76a2 2 0 1 0-3.48 0H5A1.5 1.5 0 0 1 3.5 15v-3.76a2 2 0 1 0 0-3.48V5A1.5 1.5 0 0 1 5 3.5h2.76a2 2 0 0 1 .74-1Z"/></svg>`,
    chat: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M3.5 4.5A2.5 2.5 0 0 1 6 2h8a2.5 2.5 0 0 1 2.5 2.5v6A2.5 2.5 0 0 1 14 13H8.6l-3.45 2.88A.75.75 0 0 1 4 15.3V13a2.5 2.5 0 0 1-.5-1.5v-7Z"/></svg>`,
    alert: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M8.68 2.95a1.5 1.5 0 0 1 2.64 0l6.4 11.75A1.5 1.5 0 0 1 16.4 16.95H3.6a1.5 1.5 0 0 1-1.32-2.25l6.4-11.75ZM10 7a.75.75 0 0 0-.75.75v3.25a.75.75 0 0 0 1.5 0V7.75A.75.75 0 0 0 10 7Zm0 6.75a.9.9 0 1 0 0-1.8.9.9 0 0 0 0 1.8Z"/></svg>`,
    layers: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M9.67 3.09a.75.75 0 0 1 .66 0l6.75 3.25a.75.75 0 0 1 0 1.35l-6.75 3.25a.75.75 0 0 1-.66 0L2.92 7.69a.75.75 0 0 1 0-1.35l6.75-3.25ZM3.65 10.67a.75.75 0 0 1 1-.35L10 12.9l5.35-2.58a.75.75 0 1 1 .65 1.35l-5.67 2.74a.75.75 0 0 1-.66 0L4 11.67a.75.75 0 0 1-.35-1Zm0 3.25a.75.75 0 0 1 1-.35L10 16.15l5.35-2.58a.75.75 0 1 1 .65 1.35l-5.67 2.74a.75.75 0 0 1-.66 0L4 14.92a.75.75 0 0 1-.35-1Z"/></svg>`,
    compass: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm3.45 4.55-1.9 5.05-5.05 1.9 1.9-5.05 5.05-1.9ZM10 9a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"/></svg>`,
    heart: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 16.85a.75.75 0 0 1-.47-.17C5.4 13.3 2.5 10.65 2.5 7.45A4.2 4.2 0 0 1 6.7 3.25c1.38 0 2.58.68 3.3 1.72a4.08 4.08 0 0 1 3.3-1.72 4.2 4.2 0 0 1 4.2 4.2c0 3.2-2.9 5.85-7.03 9.23a.75.75 0 0 1-.47.17Z"/></svg>`,
    link: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M11.6 4.4a3.5 3.5 0 0 1 4.95 4.95l-2.3 2.3a3.5 3.5 0 0 1-5.2-.28.75.75 0 1 1 1.14-.98 2 2 0 0 0 3 .16l2.3-2.3a2 2 0 1 0-2.83-2.83l-1.15 1.15a.75.75 0 0 1-1.06-1.06l1.15-1.15ZM8.4 15.6a3.5 3.5 0 0 1-4.95-4.95l2.3-2.3a3.5 3.5 0 0 1 5.2.28.75.75 0 1 1-1.14.98 2 2 0 0 0-3-.16l-2.3 2.3a2 2 0 1 0 2.83 2.83l1.15-1.15a.75.75 0 1 1 1.06 1.06l-1.15 1.15Z"/></svg>`,
    clip: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M13.5 4.25a2.75 2.75 0 0 0-3.89 0L4.16 9.7a4.25 4.25 0 1 0 6.01 6.01l5.2-5.2a.75.75 0 1 0-1.06-1.06l-5.2 5.2a2.75 2.75 0 0 1-3.89-3.89l5.45-5.45a1.25 1.25 0 1 1 1.77 1.77L7.3 12.22a.25.25 0 0 1-.35-.35l4.4-4.4a.75.75 0 0 0-1.06-1.06l-4.4 4.4a1.75 1.75 0 0 0 2.47 2.47l5.14-5.14a2.75 2.75 0 0 0 0-3.89Z"/></svg>`,
    send: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M3.1 3.7a.75.75 0 0 1 .84-.14l13 5.75a.75.75 0 0 1 0 1.38l-13 5.75a.75.75 0 0 1-1.03-.87l1.34-4.72 5.5-.85-5.5-.85-1.34-4.72a.75.75 0 0 1 .19-.73Z"/></svg>`,
    sliders: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M3.75 5.25a.75.75 0 0 0 0 1.5h2.38a2.25 2.25 0 0 0 4.24 0h5.88a.75.75 0 0 0 0-1.5h-5.88a2.25 2.25 0 0 0-4.24 0H3.75Zm0 8a.75.75 0 0 0 0 1.5h5.88a2.25 2.25 0 0 0 4.24 0h2.38a.75.75 0 0 0 0-1.5h-2.38a2.25 2.25 0 0 0-4.24 0H3.75Z"/></svg>`,
    male: `<svg class="icon is-m" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12.25 3.5a.75.75 0 0 1 .75-.75h3.5a.75.75 0 0 1 .75.75V7a.75.75 0 0 1-1.5 0V5.31l-2.66 2.66a4.75 4.75 0 1 1-1.06-1.06l2.66-2.66H13a.75.75 0 0 1-.75-.75ZM8.5 8.5a3.25 3.25 0 1 0 0 6.5 3.25 3.25 0 0 0 0-6.5Z"/></svg>`,
    female: `<svg class="icon is-f" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M10 2.75a4.75 4.75 0 0 0-.75 9.44v1.56H7.5a.75.75 0 0 0 0 1.5h1.75v1.5a.75.75 0 0 0 1.5 0v-1.5h1.75a.75.75 0 0 0 0-1.5h-1.75v-1.56A4.75 4.75 0 0 0 10 2.75ZM6.75 7.5a3.25 3.25 0 1 1 6.5 0 3.25 3.25 0 0 1-6.5 0Z"/></svg>`,
    bell: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2.5a5.25 5.25 0 0 0-5.25 5.25v2.77c0 .6-.2 1.18-.57 1.65l-.73.92a.75.75 0 0 0 .59 1.21h11.92a.75.75 0 0 0 .59-1.21l-.73-.92a2.63 2.63 0 0 1-.57-1.65V7.75A5.25 5.25 0 0 0 10 2.5Zm-2.1 13a2.25 2.25 0 0 0 4.2 0h-4.2Z"/></svg>`,
    shareIos: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 2.25a.75.75 0 0 1 .53.22l3 3a.75.75 0 1 1-1.06 1.06l-1.72-1.72v7.44a.75.75 0 0 1-1.5 0V4.81L7.53 6.53a.75.75 0 1 1-1.06-1.06l3-3A.75.75 0 0 1 10 2.25ZM4.5 9.75a.75.75 0 0 1 .75.75v4.75c0 .41.34.75.75.75h8a.75.75 0 0 0 .75-.75V10.5a.75.75 0 0 1 1.5 0v4.75A2.25 2.25 0 0 1 14 17.5H6a2.25 2.25 0 0 1-2.25-2.25V10.5a.75.75 0 0 1 .75-.75Z"/></svg>`,
    plusSquare: `<svg class="icon" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M5.5 3A2.5 2.5 0 0 0 3 5.5v9A2.5 2.5 0 0 0 5.5 17h9a2.5 2.5 0 0 0 2.5-2.5v-9A2.5 2.5 0 0 0 14.5 3h-9ZM10 6.25a.75.75 0 0 1 .75.75v2.25H13a.75.75 0 0 1 0 1.5h-2.25V13a.75.75 0 0 1-1.5 0v-2.25H7a.75.75 0 0 1 0-1.5h2.25V7a.75.75 0 0 1 .75-.75Z"/></svg>`
  };

  const GROWTH_SKILL_META = [
    { id: "Confidence", icon: "bolt" },
    { id: "Problem Solving", icon: "puzzle" },
    { id: "Communication", icon: "chat" }
  ];

  const PRAISE_TAG_META = [
    { id: "Quick Thinking", icon: "bolt" },
    { id: "Stepped In Early", icon: "arrowRight" },
    { id: "Clear Coordination", icon: "compass" },
    { id: "Attentive Hospitality", icon: "heart" }
  ];

  // v2.6 #9 & #11: Direct External Material Links (Name + URL ONLY, ZERO category)
  const SEED_EVENT_MATERIALS = {
    "ev-assembly-1123": [{ id: "mat-asm-1", title: "早會頒獎流程表", titleEn: "Morning Assembly Awards Rundown", url: "https://tmcss.sharepoint.com/sites/CA/Documents/2627/Rundown_1123.pdf" }],
    "ev-pe-1208": [{ id: "mat-pe-1", title: "校外評核日流程", titleEn: "PE Awards Rundown", url: "https://tmcss.sharepoint.com/sites/CA/Documents/2627/PE_Award_1208.pdf" }],
    "ev-math-1205": [{ id: "mat-math-1", title: "地下大堂登記及分流圖", titleEn: "Ground Lobby Check-In & Flow Map", url: "https://tmcss.sharepoint.com/sites/CA/Documents/2627/MathComp_Floorplan.pdf" }],
    "ev-infoday-1120": [
      { id: "mat-id-1", title: "Campus Tour Card", titleEn: "Campus Tour Card", url: "https://tmcss.sharepoint.com/sites/CA/Documents/2627/Campus_Tour_Card_2026.pdf" },
      { id: "mat-id-2", title: "全校場地及分流路線圖", titleEn: "Campus Venue & Flow Map", url: "https://tmcss.sharepoint.com/sites/CA/Documents/2627/InfoDay_Map_2026.pdf" }
    ]
  };

  function normalizeExternalUrl(raw) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return "#";
    if (/^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) return "#";
    if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
  }

  state.events.forEach((ev) => {
    if (!Array.isArray(ev.leadIds) || !ev.leadIds.length) {
      ev.leadIds = ev.leadId ? [ev.leadId] : ["5A12"];
    }
    ev.leadId = ev.leadIds[0];
    if (!ev.enabledModules) {
      ev.enabledModules = {
        script: ev.track === "Standard",
        awardees: ev.track === "Standard",
        guests: ev.track === "Standard"
      };
    }
    if (!Array.isArray(ev.materials)) {
      ev.materials = (SEED_EVENT_MATERIALS[ev.id] || []).map((m) => ({ id: m.id, title: m.title, titleEn: m.titleEn || "", url: m.url }));
    }
  });

  function getEventLeadIds(ev) {
    if (!ev) return [];
    const base = Array.isArray(ev.leadIds) && ev.leadIds.length ? ev.leadIds.filter(Boolean) : (ev.leadId ? [ev.leadId] : []);
    return Array.from(new Set(base));
  }

  function isEventLeadOn(ev, actorId = getCurrentActorId()) {
    if (!ev || !actorId) return false;
    if (getActiveEventLeadId(ev) === actorId) return true;
    return getEventLeadIds(ev).includes(actorId);
  }

  function canEditZoneDetail(ev, zoneOrShift) {
    if (!ev || !zoneOrShift) return false;
    if (isTeacher() || isLead()) return true;
    const actorId = getCurrentActorId();
    if (isEventLeadOn(ev, actorId)) return true;
    if (zoneOrShift.contactId && zoneOrShift.contactId === actorId) return true;
    return false;
  }

  function getEventEnabledModules(ev) {
    if (!ev) return { script: false, awardees: false, guests: false };
    if (ev.enabledModules) return ev.enabledModules;
    const isStd = ev.track === "Standard";
    return { script: isStd, awardees: isStd, guests: isStd };
  }

  const ATTENDANCE_OPTIONS = [
    { value: "attended", label: "Attended", tone: "tone-attended", icon: "check" },
    { value: "off", label: "Leave", tone: "tone-off", icon: "leave" },
    { value: "absent", label: "Absent", tone: "tone-absent", icon: "close" },
    { value: "covering", label: "Covering", tone: "tone-covering", icon: "swap" }
  ];

  const GROWTH_SKILLS = ["Confidence", "Problem Solving", "Communication"];
  const PRAISE_TAGS = ["Quick Thinking", "Stepped In Early", "Clear Coordination", "Attentive Hospitality"];
  const EVENT_CATEGORIES = ["早會頒獎", "校外比賽接待", "大型校內開放日", "校內典禮", "其他活動"];

  const PERSONA_CHOICES = [
    { id: "teacher", coLeadId: "", code: "LFL", name: "劉寶盈老師", roleLine: "CA Teacher in Charge", detail: "LFL · CA Teacher", avatar: "劉" },
    { id: "lead", coLeadId: "", code: "5A12", name: "陳加森", roleLine: "主席 · Event Lead", detail: "5A12 · 主席", avatar: "陳" },
    { id: "colead", coLeadId: "3C01", code: "3C01", name: "陳卓翹", roleLine: "副隊長 · 司儀 A 隊", detail: "3C01 · 司儀 A 隊", avatar: "翹" },
    { id: "colead", coLeadId: "4D21", code: "4D21", name: "冼逸熙", roleLine: "正隊長 · 接待 A 隊", detail: "4D21 · 接待 A 隊", avatar: "冼" },
    { id: "member", coLeadId: "", code: "1D06", name: "關伊晴", roleLine: "組員 · 接待 A 隊", detail: "1D06 · 接待 A 隊", avatar: "關" }
  ];

  // ===== PERMISSION HELPERS =====

  const isMember = () => state.persona === "member";
  const isHostTeacher = () => state.persona === "host";
  const isCoLead = () => state.persona === "colead";
  const isLead = () => state.persona === "lead";
  const isTeacher = () => state.persona === "teacher";
  const canManageEvents = () => isLead() || isTeacher();
  const canRequestSupport = () => isTeacher() || isHostTeacher();
  const canViewMembers = () => !isMember() && !isHostTeacher();
  const canViewKpis = () => isLead() || isTeacher();
  const canOperateLists = () => !isMember() && !isHostTeacher();
  const canEditRoster = () => !isMember() && !isHostTeacher();
  const canEditShifts = () => !isMember() && !isHostTeacher();
  const canSeeNotices = () => !isMember() && !isHostTeacher();
  const canSeeDutyCard = () => !isTeacher() && !isHostTeacher();
  const canViewTermRecord = () => !isMember() && !isHostTeacher();
  const isTwoStepDebrief = () => isCoLead() || isLead();

  function getCoLeadTeamId() {
    if (state.coLeadIdentity === "3C01") return "mc-a";
    if (state.coLeadIdentity === "4D21") return "rc-a";
    return "";
  }

  function getCoLeadTeamName() {
    const tid = getCoLeadTeamId();
    const tm = TEAMS.find((t) => t.id === tid);
    return tm ? tm.name : "";
  }

  function displayTeamName(name, teamId = "") {
    const raw = String(name || "").trim();
    if (teamId === "mc-core" || raw === "Core 資深司儀調派" || raw === "資深司儀") return "司儀 A 隊";
    return raw.replace(/^Core\s+/i, "");
  }

  const TEAM_EN_MAP = {
    "主席": "Chair",
    "司儀 A 隊": "MC Team A",
    "司儀 B 隊": "MC Team B",
    "後台 A 隊": "Backstage Team A",
    "後台 B 隊": "Backstage Team B",
    "接待 A 隊": "Reception Team A",
    "接待 B 隊": "Reception Team B"
  };

  function getActiveLocale() {
    return I18N ? I18N.resolveLocale() : "zh-HK";
  }

  function formatTeamLabel(name, loc = getActiveLocale()) {
    const clean = displayTeamName(name);
    if (loc === "en" && TEAM_EN_MAP[clean]) return TEAM_EN_MAP[clean];
    return clean;
  }

  function formatTeacherLabel(tch, loc = getActiveLocale()) {
    if (!tch) return "";
    if (loc === "en") return tch.englishName || tch.name || tch.code || "";
    return tch.name || tch.englishName || tch.code || "";
  }

  function displayVenue(venue, ev = null) {
    const loc = getActiveLocale();
    if (loc === "en" && ev && ev.venueEn) return ev.venueEn;
    if (V28 && typeof V28.formatVenue === "function") return V28.formatVenue(venue, loc);
    return String(venue || "");
  }

  function displayMaterialTitle(mat) {
    if (!mat) return "";
    if (getActiveLocale() === "en" && mat.titleEn) return mat.titleEn;
    return mat.title || mat.url || "";
  }

  function compactZoneTabLabel(title) {
    return String(title || "").replace(/[（(][^）)]*[）)]/g, "").trim() || String(title || "");
  }

  function isVenueCoveredByTitle(title, venue) {
    const t = String(title || "").replace(/\s+/g, "");
    const v = String(venue || "").replace(/\s+/g, "");
    if (!t || !v) return false;
    if (t.includes(v)) return true;
    const tokens = v
      .split(/[及、與,/·]+/)
      .map((s) => s.replace(/(?:登記枱|入口|出口|集合點|空地|工作基地|大堂入口)$/g, "").trim())
      .filter((s) => s.length >= 2);
    return tokens.length > 0 && tokens.every((tok) => t.includes(tok));
  }

  function formatShiftSubline(title, time, venue, extra = "") {
    const showVenue = venue && !isVenueCoveredByTitle(title, venue);
    return [time, showVenue ? venue : "", extra].filter(Boolean).join(" · ");
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getMember(id) {
    return state.members.find((m) => m.id === id);
  }

  function getTeacher(code) {
    return state.teachers.find((t) => t.code === code);
  }

  function displayTeacherName(tchOrCode) {
    if (V28 && typeof V28.formatTeacherName === "function") {
      const loc = I18N ? I18N.resolveLocale() : "zh-HK";
      return V28.formatTeacherName(tchOrCode, loc, state.teachers);
    }
    if (typeof tchOrCode === "object" && tchOrCode) return tchOrCode.name || tchOrCode.code || "";
    const tc = getTeacher(tchOrCode);
    return tc ? tc.name : String(tchOrCode || "");
  }

  function getCurrentEvent() {
    return state.events.find((e) => e.id === state.selectedEventId) || state.events[0] || null;
  }

  function getCurrentPersonaObj() {
    if (state.persona === "host") {
      const code = state.hostTeacherCode || "SMK";
      const tch = getTeacher(code) || { code, name: "蘇美琪老師", englishName: "Ms. So", role: "Host Teacher", avatar: "蘇" };
      const dispName = displayTeacherName(tch);
      return { id: "host", coLeadId: "", code: tch.code, name: dispName, roleLine: tch.role || "Host Teacher", detail: `${tch.code} · Host Teacher`, avatar: tch.avatar || dispName.charAt(0) };
    }
    if (state.persona === "colead") {
      return PERSONA_CHOICES.find((p) => p.id === "colead" && p.coLeadId === state.coLeadIdentity) || PERSONA_CHOICES[2];
    }
    const base = PERSONA_CHOICES.find((p) => p.id === state.persona) || PERSONA_CHOICES[0];
    if (base.id === "teacher") {
      const tch = getTeacher(base.code) || SEED_TEACHERS_BY_CODE.get(base.code);
      return { ...base, name: displayTeacherName(tch || base.code) };
    }
    return base;
  }

  function getCurrentActorId() {
    if (state.persona === "host") return state.hostTeacherCode || "SMK";
    if (state.persona === "member") return "1D06";
    if (state.persona === "colead") return state.coLeadIdentity;
    if (state.persona === "lead") return "5A12";
    return "LFL";
  }

  function isDesktop() {
    return window.matchMedia("(min-width: 841px)").matches;
  }

  // ===== UNIVERSAL SMART MEMBER FILTER ENGINE (COMPACT FACETS + MULTI-TOKEN SEARCH) =====

  function defaultSmartFilters(extra = {}) {
    return { team: "All", level: "all", gender: "all", exp: "all", role: "all", sort: "default", ...extra };
  }

  function getMemberFormNumber(m) {
    const cls = String((m && (m.cls || m.id)) || "").trim();
    const hit = /^([1-6])/.exec(cls);
    return hit ? Number(hit[1]) : 0;
  }

  function isExperiencedMember(m) {
    if (!m) return false;
    const st = computeMemberRingStatus(m);
    return st.tier === "gold" || st.isSilverFull || Boolean(m.ledEvent) || Boolean(m.adminRole) || m.team === "主席";
  }

  function isLeaderMember(m) {
    if (!m) return false;
    return m.team === "主席" || isStudentGroupLead(m) || m.adminRole === "Core";
  }

  function isLeadElectionEligible(m) {
    if (!m) return false;
    return computeMemberRingStatus(m).leadEligible;
  }

  function isChairElectionEligible(m) {
    if (!m) return false;
    return computeMemberRingStatus(m).chairEligible;
  }

  function isElectionEligibleMember(m) {
    if (!m) return false;
    return computeMemberRingStatus(m).electionUnlocked;
  }

  function countActiveSmartFilters(f, includeTeam = true) {
    if (!f) return 0;
    let n = 0;
    if (includeTeam && f.team && f.team !== "All") n += 1;
    if (f.level && f.level !== "all") n += 1;
    if (f.gender && f.gender !== "all") n += 1;
    if (f.exp && f.exp !== "all") n += 1;
    if (f.role && f.role !== "all") n += 1;
    if (f.sort && f.sort !== "default") n += 1;
    return n;
  }

  function memberMatchesToken(m, tok) {
    if (!tok) return true;
    const form = getMemberFormNumber(m);
    const isSenior = form >= 4;
    const isJunior = form >= 1 && form <= 3;
    const g = String(m.gender || "").toUpperCase();
    const exp = isExperiencedMember(m);
    const leader = isLeaderMember(m);
    if (tok === "男" || tok === "male" || tok === "boy" || tok === "m") return g === "M";
    if (tok === "女" || tok === "female" || tok === "girl" || tok === "f") return g === "F";
    if (tok === "高中" || tok === "senior" || tok === "高年級") return isSenior;
    if (tok === "初中" || tok === "junior" || tok === "低年級") return isJunior;
    if (tok === "資深" || tok === "有經驗" || tok === "經驗" || tok === "exp" || tok === "experienced") return exp;
    if (tok === "新" || tok === "新力軍" || tok === "新手" || tok === "new" || tok === "newer") return !exp;
    if (tok === "銅" || tok === "銅環" || tok === "bronze") return computeMemberRingStatus(m).tier === "bronze";
    if (tok === "銀" || tok === "銀環" || tok === "silver") return computeMemberRingStatus(m).tier === "silver";
    if (tok === "金" || tok === "金環" || tok === "gold") return computeMemberRingStatus(m).tier === "gold";
    if (tok === "滿銀" || tok === "組長選拔" || tok === "隊長選拔" || tok === "lead-eligible") return isLeadElectionEligible(m);
    if (tok === "爆金" || tok === "滿金" || tok === "主席選拔" || tok === "chair-eligible") return isChairElectionEligible(m);
    if (tok === "選拔" || tok === "election") return isElectionEligibleMember(m);
    if (tok === "幹事" || tok === "隊長" || tok === "領袖" || tok === "lead" || tok === "leader") return leader;
    if (tok === "導賞" || tok === "tour") return Boolean(m.campusTour);
    const formZh = { "中一": 1, "中二": 2, "中三": 3, "中四": 4, "中五": 5, "中六": 6, "s1": 1, "s2": 2, "s3": 3, "s4": 4, "s5": 5, "s6": 6, "f1": 1, "f2": 2, "f3": 3, "f4": 4, "f5": 5, "f6": 6 };
    if (formZh[tok]) return form === formZh[tok];
    const hay = `${m.id} ${m.cls} ${m.no || ""} ${m.name} ${m.team} ${m.role} ${formatTeamLabel(m.team)}`.toLowerCase();
    return hay.includes(tok);
  }

  function matchesSmartMemberFilters(m, f, query = "", includeTeam = true) {
    if (!m) return false;
    const flt = f || {};
    if (includeTeam && flt.team && flt.team !== "All" && m.team !== flt.team) return false;
    const form = getMemberFormNumber(m);
    if (flt.level === "senior" && form < 4) return false;
    if (flt.level === "junior" && (form < 1 || form > 3)) return false;
    if (flt.gender === "M" && m.gender !== "M") return false;
    if (flt.gender === "F" && m.gender !== "F") return false;
    if (flt.exp === "bronze" && computeMemberRingStatus(m).tier !== "bronze") return false;
    if (flt.exp === "silver" && computeMemberRingStatus(m).tier !== "silver") return false;
    if (flt.exp === "gold" && computeMemberRingStatus(m).tier !== "gold") return false;
    if (flt.exp === "experienced" && !isExperiencedMember(m)) return false;
    if (flt.exp === "new" && isExperiencedMember(m)) return false;
    if (flt.role === "leaders" && !isLeaderMember(m)) return false;
    if (flt.role === "members" && isLeaderMember(m)) return false;
    const tokens = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    return tokens.every((tok) => memberMatchesToken(m, tok));
  }

  function sortSmartMembers(list, sortKey = "default", eventId = "") {
    if (sortKey === "fair") {
      return list.slice().sort((a, b) => {
        const diff = Number(a.attendanceCount || 0) - Number(b.attendanceCount || 0);
        if (diff !== 0) return diff;
        return String(a.id).localeCompare(String(b.id));
      });
    }
    if (sortKey === "exp") {
      return list.slice().sort((a, b) => {
        const diff = Number(b.attendanceCount || 0) - Number(a.attendanceCount || 0);
        if (diff !== 0) return diff;
        return compareMembersByRole(a, b, eventId);
      });
    }
    return sortRosterEntries(list, eventId);
  }

  function computeSelectionMix(ids) {
    const arr = Array.isArray(ids) ? ids : [];
    let males = 0, females = 0, seniors = 0, juniors = 0;
    arr.forEach((id) => {
      const m = getMember(id) || SEED_MEMBERS_BY_ID.get(id);
      if (!m) return;
      if (m.gender === "M") males += 1;
      else if (m.gender === "F") females += 1;
      const form = getMemberFormNumber(m);
      if (form >= 4) seniors += 1;
      else if (form >= 1) juniors += 1;
    });
    const gTotal = males + females;
    const lTotal = seniors + juniors;
    return {
      total: arr.length,
      males,
      females,
      seniors,
      juniors,
      mPct: gTotal ? Math.round((males / gTotal) * 100) : 0,
      fPct: gTotal ? Math.round((females / gTotal) * 100) : 0,
      srPct: lTotal ? Math.round((seniors / lTotal) * 100) : 0,
      jrPct: lTotal ? Math.round((juniors / lTotal) * 100) : 0
    };
  }

  function renderSelectionMixVisual(ids, target = 0) {
    const mix = computeSelectionMix(ids);
    const loc = I18N ? I18N.resolveLocale() : "zh-HK";
    const met = target > 0 && mix.total >= target;
    const gAria = loc === "en" ? `${mix.males} male, ${mix.females} female` : `${mix.males} 男 · ${mix.females} 女`;
    const lAria = loc === "en" ? `${mix.seniors} senior, ${mix.juniors} junior` : `${mix.seniors} 高中 · ${mix.juniors} 初中`;
    const srKey = loc === "en" ? "Sr" : "高";
    const jrKey = loc === "en" ? "Jr" : "初";
    return `
      <div id="picker-mix-strip" class="picker-mix-strip ${mix.total === 0 ? "is-empty" : ""}" data-mix-target="${target || 0}">
        <span class="mix-total-pill ${met ? "is-met" : ""}" title="${esc(t("selectedCountLabel", { n: mix.total }))}">
          ${ICONS.people}
          <span class="mix-total-val">${mix.total}${target > 0 ? `<span class="mix-target">/${target}</span>` : ""}</span>
        </span>
        <div class="mix-meters">
          <div class="mix-meter is-gender" title="${esc(gAria)}" aria-label="${esc(gAria)}">
            ${ICONS.male}
            <span class="mix-val" data-mix-val="m">${mix.males}</span>
            <span class="mix-bar" aria-hidden="true">
              <span class="mix-seg is-m ${mix.males === 0 ? "is-zero" : ""}" data-mix-seg="m" style="inline-size:${mix.mPct}%;"></span>
              <span class="mix-seg is-f ${mix.females === 0 ? "is-zero" : ""}" data-mix-seg="f" style="inline-size:${mix.fPct}%;"></span>
            </span>
            <span class="mix-val" data-mix-val="f">${mix.females}</span>
            ${ICONS.female}
          </div>
          <div class="mix-meter is-level" title="${esc(lAria)}" aria-label="${esc(lAria)}">
            <span class="mix-key is-sr" aria-hidden="true">${srKey}</span>
            <span class="mix-val" data-mix-val="sr">${mix.seniors}</span>
            <span class="mix-bar" aria-hidden="true">
              <span class="mix-seg is-sr ${mix.seniors === 0 ? "is-zero" : ""}" data-mix-seg="sr" style="inline-size:${mix.srPct}%;"></span>
              <span class="mix-seg is-jr ${mix.juniors === 0 ? "is-zero" : ""}" data-mix-seg="jr" style="inline-size:${mix.jrPct}%;"></span>
            </span>
            <span class="mix-val" data-mix-val="jr">${mix.juniors}</span>
            <span class="mix-key is-jr" aria-hidden="true">${jrKey}</span>
          </div>
        </div>
      </div>
    `;
  }

  function updatePickerMixVisualInPlace(ids, target = 0) {
    const strip = document.getElementById("picker-mix-strip");
    if (!strip) return;
    const mix = computeSelectionMix(ids);
    const loc = I18N ? I18N.resolveLocale() : "zh-HK";
    strip.classList.toggle("is-empty", mix.total === 0);
    const pill = strip.querySelector(".mix-total-pill");
    if (pill) {
      pill.classList.toggle("is-met", target > 0 && mix.total >= target);
      pill.title = t("selectedCountLabel", { n: mix.total });
      const valEl = pill.querySelector(".mix-total-val");
      if (valEl) valEl.innerHTML = `${mix.total}${target > 0 ? `<span class="mix-target">/${target}</span>` : ""}`;
    }
    const setVal = (k, v) => {
      const el = strip.querySelector(`[data-mix-val="${k}"]`);
      if (el) el.textContent = String(v);
    };
    const setSeg = (k, pct, count) => {
      const el = strip.querySelector(`[data-mix-seg="${k}"]`);
      if (!el) return;
      el.style.inlineSize = `${pct}%`;
      el.classList.toggle("is-zero", count === 0);
    };
    setVal("m", mix.males);
    setVal("f", mix.females);
    setVal("sr", mix.seniors);
    setVal("jr", mix.juniors);
    setSeg("m", mix.mPct, mix.males);
    setSeg("f", mix.fPct, mix.females);
    setSeg("sr", mix.srPct, mix.seniors);
    setSeg("jr", mix.jrPct, mix.juniors);
    const gEl = strip.querySelector(".mix-meter.is-gender");
    if (gEl) {
      const gAria = loc === "en" ? `${mix.males} male, ${mix.females} female` : `${mix.males} 男 · ${mix.females} 女`;
      gEl.title = gAria;
      gEl.setAttribute("aria-label", gAria);
    }
    const lEl = strip.querySelector(".mix-meter.is-level");
    if (lEl) {
      const lAria = loc === "en" ? `${mix.seniors} senior, ${mix.juniors} junior` : `${mix.seniors} 高中 · ${mix.juniors} 初中`;
      lEl.title = lAria;
      lEl.setAttribute("aria-label", lAria);
    }
  }

  function formatMemberCompactMeta(m) {
    if (!m) return "";
    const posKey = getMemberPositionKey(m);
    if (posKey === "chair") return t("memberRoleChair");
    if (posKey === "teamlead" || posKey === "deputy") {
      return `${formatTeamLabel(m.team)} · ${getMemberRoleDisplay(m)}`;
    }
    return formatTeamLabel(m.team);
  }

  function renderActiveSmartFilterTokens(f, scope, includeTeam = true) {
    if (!f) return "";
    const tokens = [];
    if (includeTeam && f.team && f.team !== "All") tokens.push({ key: "team", label: formatTeamLabel(f.team) });
    if (f.level && f.level !== "all") tokens.push({ key: "level", label: f.level === "senior" ? t("levelSenior") : t("levelJunior") });
    if (f.gender && f.gender !== "all") tokens.push({ key: "gender", label: f.gender === "M" ? t("genderMale") : t("genderFemale") });
    if (f.exp && f.exp !== "all") {
      const expLbl = f.exp === "bronze" ? t("expBronze")
        : f.exp === "silver" ? t("expSilver")
        : f.exp === "gold" ? t("expGold")
        : f.exp === "experienced" ? t("expExperienced")
        : t("expNew");
      tokens.push({ key: "exp", label: expLbl });
    }
    if (f.role && f.role !== "all") tokens.push({ key: "role", label: f.role === "leaders" ? t("roleLeaders") : t("roleMembers") });
    if (f.sort && f.sort !== "default") tokens.push({ key: "sort", label: f.sort === "fair" ? t("sortFair") : t("sortExp") });
    if (!tokens.length) return "";
    return `
      <div class="active-filter-tokens">
        ${tokens.map((tk) => `
          <button type="button" class="filter-token-pill" data-action="clear-smart-filter-key" data-filter-scope="${esc(scope)}" data-filter-key="${esc(tk.key)}">
            <span>${esc(tk.label)}</span>
            ${ICONS.close}
          </button>
        `).join("")}
      </div>
    `;
  }

  function computeSmartFilterMatchCount(flt, scope, includeTeam) {
    if (scope === "modal" && state.modal) {
      const q = state.modal.query || "";
      const list = state.modal.type === "zone-people-picker"
        ? state.members
        : (state.modal.type === "pick-member" ? state.members.filter((m) => m.team !== "主席") : state.members);
      return list.filter((m) => matchesSmartMemberFilters(m, flt, q, includeTeam)).length;
    }
    const q = state.memberSearch || "";
    const coLeadOwnTeam = isCoLead() ? getCoLeadTeamName() : "";
    const activeFilter = coLeadOwnTeam || state.teamFilter || "AllPeople";
    return state.members.filter((m) => {
      if (coLeadOwnTeam && m.team !== coLeadOwnTeam) return false;
      if (!coLeadOwnTeam && activeFilter !== "AllPeople" && activeFilter !== "All" && activeFilter !== "Students") {
        if (activeFilter === "Leadership" && !(m.team === "主席" || isStudentGroupLead(m))) return false;
        else if (activeFilter === "ElectionEligible" && !isElectionEligibleMember(m)) return false;
        else if (!["Leadership", "ElectionEligible", "CaTeachers", "HostTeachers", "Teachers"].includes(activeFilter) && m.team !== activeFilter) return false;
      }
      return matchesSmartMemberFilters(m, flt, q, includeTeam);
    }).length;
  }

  function renderSmartFilterPopoverContent(f, scope, includeTeam = true) {
    const flt = f || defaultSmartFilters();
    const activeCount = countActiveSmartFilters(flt, includeTeam);
    const matchCount = computeSmartFilterMatchCount(flt, scope, includeTeam);
    const renderSeg = (key, label, opts) => `
      <div class="sf-group">
        <span class="sf-label">${esc(label)}</span>
        <div class="segmented sf-seg" role="radiogroup" aria-label="${esc(label)}">
          ${opts.map((o) => `
            <button type="button" role="radio" aria-checked="${flt[key] === o.val}" class="seg-item ${flt[key] === o.val ? "active" : ""}" data-action="set-smart-filter" data-filter-scope="${esc(scope)}" data-filter-key="${esc(key)}" data-filter-val="${esc(o.val)}">
              ${o.dot ? `<span class="sf-tier-dot is-${o.dot}" aria-hidden="true"></span>` : ""}${esc(o.lbl)}
            </button>
          `).join("")}
        </div>
      </div>
    `;
    const formatFilterTeamChip = (tc) => {
      if (tc === "All") return t("genderAll");
      const lbl = formatTeamLabel(tc);
      return (I18N && I18N.resolveLocale() === "en") ? lbl.replace(/\s+Team\s+/i, " ") : lbl;
    };
    const teamChoices = ["All", "主席", ...TEAMS.map((tm) => tm.name)];
    const teamHtml = includeTeam ? `
      <div class="sf-group">
        <span class="sf-label">${esc(t("teamLabel"))}</span>
        <div class="sf-team-grid">
          ${teamChoices.map((tc) => `
            <button type="button" class="sf-team-opt ${(flt.team || "All") === tc ? "active" : ""}" data-action="set-smart-filter" data-filter-scope="${esc(scope)}" data-filter-key="team" data-filter-val="${esc(tc)}">
              ${esc(formatFilterTeamChip(tc))}
            </button>
          `).join("")}
        </div>
      </div>
    ` : "";
    return `
      <div class="sf-head">
        <span class="sf-head-lead">
          <span class="sf-title">${esc(t("filterMembers"))}</span>
          <span class="sf-match-pill">${esc(t("filterMatchesCount", { n: matchCount }))}</span>
        </span>
        ${activeCount ? `<button type="button" class="sf-reset-btn" data-action="reset-smart-filters" data-filter-scope="${esc(scope)}">${esc(t("clearFilters"))}</button>` : ""}
      </div>
      ${teamHtml}
      ${renderSeg("level", t("filterLevel"), [
        { val: "all", lbl: t("levelAll") },
        { val: "senior", lbl: t("levelSenior") },
        { val: "junior", lbl: t("levelJunior") }
      ])}
      ${renderSeg("gender", t("filterGender"), [
        { val: "all", lbl: t("genderAll") },
        { val: "M", lbl: t("genderMale") },
        { val: "F", lbl: t("genderFemale") }
      ])}
      ${renderSeg("exp", t("filterExp"), [
        { val: "all", lbl: t("expAll") },
        { val: "bronze", lbl: t("expBronze"), dot: "bronze" },
        { val: "silver", lbl: t("expSilver"), dot: "silver" },
        { val: "gold", lbl: t("expGold"), dot: "gold" }
      ])}
      ${renderSeg("role", t("filterRole"), [
        { val: "all", lbl: t("roleAll") },
        { val: "leaders", lbl: t("roleLeaders") },
        { val: "members", lbl: t("roleMembers") }
      ])}
      ${renderSeg("sort", t("filterSort"), [
        { val: "default", lbl: t("sortDefault") },
        { val: "fair", lbl: t("sortFair") },
        { val: "exp", lbl: t("sortExp") }
      ])}
    `;
  }

  // ===== BACKEND ZERO-DRIFT BRIDGE HELPERS (H1-H6) =====

  function getBackend() {
    return (typeof window !== "undefined" && window.CABackend) ? window.CABackend : null;
  }

  function getBackendState() {
    const b = getBackend();
    return b ? b.getState() : null;
  }

  function getBackendEvent(eventId) {
    const bState = getBackendState();
    return (bState && bState.events && bState.events[eventId]) ? bState.events[eventId] : null;
  }

  function mapUiStatusToEngine(uiStatus) {
    if (uiStatus === "attended") return "ATTENDED";
    if (uiStatus === "off") return "LEAVE_EXCUSED";
    if (uiStatus === "absent") return "ABSENT_UNEXCUSED";
    if (uiStatus === "covering") return "COVERING";
    return "UNMARKED";
  }

  function mapEngineStatusToUi(engineStatus) {
    if (engineStatus === "ATTENDED") return "attended";
    if (engineStatus === "LEAVE_EXCUSED" || engineStatus === "LEAVE_UNEXCUSED") return "off";
    if (engineStatus === "ABSENT_UNEXCUSED") return "absent";
    if (engineStatus === "COVERING") return "covering";
    return "attended";
  }

  function dispatchBackend(cmd) {
    const b = getBackend();
    if (!b) return null;
    try {
      return b.dispatchCommand(cmd);
    } catch {
      return null;
    }
  }

  function getEventDebriefAccess(ev) {
    if (!ev) return { visible: false, canSubmitSignOut: false, canSubmitCloseOut: false, readOnly: false };
    const b = getBackend();
    if (b) {
      const access = b.getDebriefAccess(ev.id, getCurrentActorId());
      if (access) return access;
    }
    return {
      visible: Boolean(ev.isPast),
      canSubmitSignOut: !isTeacher(),
      canSubmitCloseOut: !isMember(),
      readOnly: false
    };
  }

  function getActiveEventLeadId(ev) {
    if (!ev) return "";
    const bEv = getBackendEvent(ev.id);
    return (bEv && bEv.activeEventLeadId) ? bEv.activeEventLeadId : (ev.leadId || "");
  }

  function getRecommendedTeamIds(eventId) {
    const b = getBackend();
    if (!b) return new Set();
    try {
      const suggestions = b.getAutoRotationSuggestion(eventId || state.selectedEventId, ["mc", "bs", "rc"]);
      const set = new Set();
      Object.values(suggestions || {}).forEach((s) => {
        if (s && s.recommendedTeamId) set.add(s.recommendedTeamId);
      });
      return set;
    } catch {
      return new Set();
    }
  }

  function humanizeAuditReason(reason) {
    const r = String(reason || "").trim();
    if (!r) return "";
    const map = {
      CLOCK_OPEN_WINDOW: "Assembly window opened",
      CLOCK_LIVE_WINDOW: "Event started",
      CLOCK_DEBRIEF_OPEN: "Event ended · Debrief unlocked",
      SLA_BREACHED: "Roll-call SLA reached",
      PRIMARY_CO_LEAD_UNAVAILABLE_PARTNER_BACKUP: "Backup Co-Lead covering"
    };
    if (map[r]) return map[r];
    if (/^[A-Z0-9_]+$/.test(r)) {
      return r.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
    }
    return r;
  }

  const SHIFT_JOB_TYPES = [
    { id: "reception", label: "接待", color: "var(--ca-reception)" },
    { id: "mc", label: "司儀", color: "var(--ca-mc)" },
    { id: "backstage", label: "後台", color: "var(--ca-backstage)" },
    { id: "tour", label: "導賞", color: "var(--ca-tour)" },
    { id: "ops", label: "場務", color: "var(--ca-ops)" }
  ];

  function inferShiftJobType(title) {
    const t = String(title || "");
    if (/司儀|講台|報幕/.test(t)) return "mc";
    if (/後台|獎品|音響|台側|器材/.test(t)) return "backstage";
    if (/導賞|校園遊|參觀/.test(t)) return "tour";
    if (/總台|場務|控制|基地|主控/.test(t)) return "ops";
    return "reception";
  }

  function getShiftJobTypeMeta(jobType) {
    return SHIFT_JOB_TYPES.find((j) => j.id === jobType) || SHIFT_JOB_TYPES[0];
  }

  function formatRollCallScopeName(scopeKey, evObj) {
    if (!scopeKey || scopeKey === "ALL") return t("rollCallScopeAll");
    if (scopeKey === "__LEADS__") return t("roleLeaders");
    if (scopeKey === "__EVENT_LEAD__") return t("eventLead");
    if (scopeKey === "__POOL__") return t("shiftsZones");
    const tm = TEAMS.find((tmItem) => tmItem.id === scopeKey || tmItem.name === scopeKey);
    if (tm) return formatTeamLabel(tm.name);
    if (evObj) {
      const ps = (evObj.poolShifts || []).find((s) => s.id === scopeKey);
      if (ps) return ps.title;
      for (const d of evObj.dayShifts || []) {
        const z = (d.zones || []).find((zn) => zn.id === scopeKey);
        if (z) return z.title;
      }
    }
    return formatTeamLabel(String(scopeKey).replace(/^_+|_+$/g, ""));
  }

  function getMemberPreferredEventId(memberId) {
    const upcomingDuty = state.events.find((ev) => !ev.isPast && getEventRosterIds(ev).includes(memberId));
    if (upcomingDuty) return upcomingDuty.id;
    const anyDuty = state.events.find((ev) => getEventRosterIds(ev).includes(memberId));
    if (anyDuty) return anyDuty.id;
    return state.selectedEventId || (state.events[0] ? state.events[0].id : "ev-assembly-1123");
  }

  function syncClockForEvent(evId) {
    const b = getBackend();
    if (!b || !evId) return;
    if (state.clockPreset && state.clockPreset !== "before") {
      b.setSimulatedClock(state.clockPreset, evId);
    }
  }

  function getEscalationReasonLabel(tier, reason) {
    const r = String(reason || "");
    if (!r || r === "PRIMARY_CO_LEAD_ACTIVE" || r === "EVENT_LEAD_MARKS_CO_LEADS" || r === "EVENT_LEAD_OVERSIGHT" || r === "OWN_LEAD_ACTIVE") {
      return "";
    }
    if (tier === "TIER_1_CO_LEAD_BACKUP" || r === "PRIMARY_CO_LEAD_UNAVAILABLE_PARTNER_BACKUP") return t("escTier1");
    if (tier === "TIER_2_EVENT_LEAD" || r === "SLA_T2_BREACH" || r === "BOTH_CO_LEADS_UNAVAILABLE") return t("escTier2");
    if (tier === "TIER_3_CA_TEACHER" || r === "SLA_T3_OR_EVENT_END_BREACH" || r === "LEADS_ROLL_CALL_SLA_T3_BREACH" || r === "ALL_STUDENT_LEADS_UNAVAILABLE") return t("escTier3");
    if (r === "EXPLICIT_DELEGATION_TO_CO_LEAD" || r === "EXPLICIT_DELEGATION_TO_EVENT_LEAD") return t("escTier1");
    return "";
  }

  function getUniversalAwardText(aw) {
    if (!aw) return "";
    if (typeof aw.award === "string" && aw.award.trim()) return aw.award.trim();
    return [aw.subject, aw.level].filter(Boolean).join(" · ");
  }

  function stripRoundPrefix(title, idx) {
    const raw = String(title || "").trim();
    const cleaned = raw.replace(/^第[一二三四五六七八九十\d]+輪[：:\s]*/, "").trim();
    return cleaned || raw || `Round ${idx + 1}`;
  }

  function sanitizeRareNote(rawNote) {
    return String(rawNote || "")
      .replace(/重複得獎/g, "")
      .replace(/已畢業延後/g, "")
      .replace(/Event\s*Lead\s*須先交接/gi, "")
      .replace(/^[\s·、,，;；]+|[\s·、,，;；]+$/g, "")
      .trim();
  }

  function isAwardRedundantWithRound(awardText, roundTitle, roundAwardees) {
    const aw = String(awardText || "").trim();
    if (!aw) return true;
    const rTitle = String(roundTitle || "").trim();
    if (!rTitle) return false;
    if (rTitle.includes(aw)) return true;
    const parts = aw.split(/[·・/|]+/).map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0 && parts.every((p) => rTitle.includes(p))) return true;
    // If every active student in this round shares the exact same award string AND the round title already states the award level, suppress the duplicate subtitle!
    const activeAwards = (roundAwardees || [])
      .filter((a) => a.status !== "deferred")
      .map((a) => getUniversalAwardText(a))
      .filter(Boolean);
    const allSame = activeAwards.length > 0 && activeAwards.every((x) => x === aw);
    if (allSame && parts.some((p) => p.length >= 3 && rTitle.includes(p))) return true;
    return false;
  }

  function getCompiledAwardeeLookup(ev, roundsOverride = null) {
    const b = getBackend();
    const compiled = (b && ev) ? b.getCompiledAwardeesAndScript(ev.id) : null;
    const byId = new Map();
    const byKey = new Map();
    if (compiled && Array.isArray(compiled.rounds)) {
      compiled.rounds.forEach((r) => {
        (r.awardees || []).forEach((a) => {
          if (a.id) byId.set(a.id, a);
          byKey.set(`${a.cls || ""}|${a.name || ""}`, a);
        });
      });
    }
    // Live repeat count across currently rendered/draft rounds so edits reflect instantly
    const rounds = roundsOverride || (ev && ev.awardRounds) || [];
    const liveCounts = new Map();
    rounds.forEach((r) => {
      (r.awardees || []).forEach((a) => {
        if (a.status === "deferred") return;
        const k = `${a.cls || ""}|${a.name || ""}`;
        liveCounts.set(k, (liveCounts.get(k) || 0) + 1);
      });
    });
    const activeLeadId = getActiveEventLeadId(ev);
    const activeLead = getMember(activeLeadId);
    return {
      compiled,
      resolve(aw) {
        const eng = (aw.id && byId.get(aw.id)) || byKey.get(`${aw.cls || ""}|${aw.name || ""}`) || null;
        const k = `${aw.cls || ""}|${aw.name || ""}`;
        const liveCount = liveCounts.get(k) || 1;
        const repeatCount = Math.max(eng ? (eng.repeatCount || 1) : 1, liveCount);
        const isDeferred = aw.status === "deferred" || Boolean(eng && eng.isDeferred);
        const isRepeat = !isDeferred && repeatCount >= 2;
        const isHandover = Boolean(
          (eng && (eng.isActiveEventLeadAwardee || eng.isOnDutyStaffAwardee)) ||
          (activeLead && aw.name === activeLead.name && (!aw.cls || aw.cls === activeLead.cls))
        );
        return { repeatCount, isRepeat, isHandover, isDeferred };
      }
    };
  }

  function checkProactiveGates(forceOpen = false, opts = {}) {
    const b = getBackend();
    if (!b) return;
    const actorId = getCurrentActorId();
    const res = b.getProactiveGates(actorId);
    const gates = (res && Array.isArray(res.blockingGates)) ? res.blockingGates : [];
    if (!gates.length) {
      if (state.modal && state.modal.type === "rollcall-gate") {
        state.modal = null;
        renderModal();
      }
      return;
    }
    const prevKey = state.modal && state.modal.type === "rollcall-gate" && state.modal.gate ? state.modal.gate.gateKey : "";
    const activeGate = (!opts.justAdvanced && prevKey && gates.find((g) => g.gateKey === prevKey)) || gates[0];
    const gateSig = `${actorId}::${activeGate.gateKey}::${activeGate.phase || "ARRIVAL"}`;
    const sameGate = state.modal && state.modal.type === "rollcall-gate" && state.modal.gateSig === gateSig;
    const keepView = sameGate ? (state.modal.view || "list") : "list";
    if (!state.modal || forceOpen || state.modal.type === "rollcall-gate") {
      state.sheetStack = [];
      state.modal = {
        type: "rollcall-gate",
        gate: activeGate,
        gateSig,
        view: keepView,
        justAdvanced: Boolean(opts.justAdvanced)
      };
      renderModal();
    }
  }

  // ===== #12 SMART AVATAR GLYPH DISAMBIGUATION =====

  let _glyphCacheKey = "";
  let _glyphCacheMap = new Map();

  function stripHonourTitle(fullName) {
    return String(fullName || "")
      .replace(/(?:副校長|老師)$/g, "")
      .replace(/^[A-Za-z0-9.\s]+/, "")
      .trim();
  }

  function getSmartAvatarGlyphMap() {
    const key = `${state.members.length}:${state.teachers.length}:${state.teachers.map((t) => t.code).join(",")}`;
    if (_glyphCacheKey === key) return _glyphCacheMap;

    const groups = new Map();
    const pushItem = (styleKey, id, cleanName, fallback) => {
      if (!groups.has(styleKey)) groups.set(styleKey, []);
      groups.get(styleKey).push({ id, cleanName, fallback });
    };

    state.members.forEach((m) => {
      const styleKey = m.team === "主席"
        ? "CHAIR"
        : (isStudentGroupLead(m) ? `LEAD:${m.team}` : `MEM:${m.team}`);
      const clean = stripHonourTitle(m.name);
      pushItem(styleKey, `student:${m.id}`, clean, surnameOf(m.name));
    });

    state.teachers.forEach((t) => {
      const styleKey = isInternalCaTeacher(t) ? "CA_TEACHER" : "EXT_TEACHER";
      const clean = stripHonourTitle(t.name);
      pushItem(styleKey, `teacher:${t.code}`, clean, t.avatar || String(t.code || "T")[0].toUpperCase());
    });

    const out = new Map();
    groups.forEach((items) => {
      const firstCounts = new Map();
      items.forEach((it) => {
        const ch = it.cleanName ? it.cleanName[0] : it.fallback;
        firstCounts.set(ch, (firstCounts.get(ch) || 0) + 1);
      });
      const used = new Set();
      items.forEach((it) => {
        const ch = it.cleanName ? it.cleanName[0] : it.fallback;
        if (firstCounts.get(ch) === 1) {
          out.set(it.id, ch);
          used.add(ch);
        }
      });
      const colliding = items.filter((it) => {
        const ch = it.cleanName ? it.cleanName[0] : it.fallback;
        return firstCounts.get(ch) > 1;
      });
      const lastCounts = new Map();
      colliding.forEach((it) => {
        const last = it.cleanName.length >= 2 ? it.cleanName[it.cleanName.length - 1] : it.fallback;
        lastCounts.set(last, (lastCounts.get(last) || 0) + 1);
      });
      colliding.forEach((it) => {
        const nm = it.cleanName;
        const last = nm.length >= 2 ? nm[nm.length - 1] : "";
        const mid = nm.length >= 3 ? nm[1] : "";
        let chosen = "";
        if (last && !used.has(last) && lastCounts.get(last) === 1) {
          chosen = last;
        } else if (mid && !used.has(mid)) {
          chosen = mid;
        } else if (last && !used.has(last)) {
          chosen = last;
        } else {
          chosen = nm.length >= 2 ? nm.slice(-2) : (nm || it.fallback);
        }
        out.set(it.id, chosen);
        used.add(chosen);
      });
    });

    _glyphCacheKey = key;
    _glyphCacheMap = out;
    return out;
  }

  function resolveSmartAvatarGlyph(kind, idOrCode, fallbackName = "") {
    const map = getSmartAvatarGlyphMap();
    const hit = map.get(`${kind}:${idOrCode}`);
    if (hit) return hit;
    if (kind === "teacher") {
      const tc = getTeacher(idOrCode) || SEED_TEACHERS_BY_CODE.get(idOrCode);
      if (tc && tc.avatar) return tc.avatar;
      if (fallbackName) return surnameOf(fallbackName);
      return teacherAvatarOf(idOrCode);
    }
    const m = getMember(idOrCode) || SEED_MEMBERS_BY_ID.get(idOrCode);
    if (m && m.name) return surnameOf(m.name);
    if (fallbackName) return surnameOf(fallbackName);
    return surnameOf(idOrCode);
  }

  // Defensive surname extractor (#B12): NEVER returns a digit 0-9 (fixes "5" from "5A12")
  function surnameOf(fullName) {
    const raw = String(fullName || "").trim();
    const withoutClassCode = raw.replace(/^\d+[A-Za-z]\d+\s*/g, "").replace(/^[0-9.\s-]+/, "").trim();
    const cjk = withoutClassCode.match(/[\u4E00-\u9FFF\u3400-\u4DBF]/);
    if (cjk) return cjk[0];
    const letter = withoutClassCode.match(/[A-Za-z]/);
    if (letter) return letter[0].toUpperCase();
    return "?";
  }

  function teacherAvatarOf(code) {
    const tc = getTeacher(code) || SEED_TEACHERS_BY_CODE.get(code);
    if (tc && tc.avatar) return tc.avatar;
    return surnameOf(tc ? tc.name : code);
  }

  // Carson's 6-Team Muted Editorial Colour Palette & Role-Coded Avatar Helpers (Zero 非輪值 #B10)
  const TEAM_COLORS = {
    "司儀 A 隊": "var(--ca-team-mc-a)",
    "司儀 B 隊": "var(--ca-team-mc-b)",
    "後台 A 隊": "var(--ca-team-bs-a)",
    "後台 B 隊": "var(--ca-team-bs-b)",
    "接待 A 隊": "var(--ca-team-rc-a)",
    "接待 B 隊": "var(--ca-team-rc-b)",
    "主席": "var(--ca-avatar-event-lead)",
    "資深司儀": "var(--ca-team-mc-a)",
    "mc-a": "var(--ca-team-mc-a)",
    "mc-b": "var(--ca-team-mc-b)",
    "bs-a": "var(--ca-team-bs-a)",
    "bs-b": "var(--ca-team-bs-b)",
    "rc-a": "var(--ca-team-rc-a)",
    "rc-b": "var(--ca-team-rc-b)"
  };

  function getTeamColor(teamNameOrId) {
    const raw = String(teamNameOrId || "").trim();
    if (TEAM_COLORS[raw]) return TEAM_COLORS[raw];
    const disp = displayTeamName(raw);
    if (TEAM_COLORS[disp]) return TEAM_COLORS[disp];
    if (raw.startsWith("mc") || raw.includes("司儀")) return "var(--ca-team-mc-a)";
    if (raw.startsWith("bs") || raw.includes("後台")) return "var(--ca-team-bs-a)";
    if (raw.startsWith("rc") || raw.includes("接待")) return "var(--ca-team-rc-a)";
    if (raw.includes("主席")) return "var(--ca-avatar-event-lead)";
    return "var(--ca-team-neutral)";
  }

  function isInternalCaTeacher(t) {
    return Boolean(t && (t.isInternal === true || t.department === "Courtesy Ambassadors"));
  }

  // Autonomous Bronze -> Silver -> Gold Progression Engine (Zero Manual Config)
  function getStreamKeyForTeam(teamName) {
    const raw = String(teamName || "");
    if (raw.includes("司儀") || /MC/i.test(raw)) return "mc";
    if (raw.includes("後台") || /Backstage/i.test(raw)) return "backstage";
    if (raw.includes("接待") || /Reception/i.test(raw)) return "reception";
    return "chair";
  }

  function computeStreamEqualiserMap() {
    const sums = { mc: 0, backstage: 0, reception: 0 };
    const counts = { mc: 0, backstage: 0, reception: 0 };
    (state.members || []).forEach((m) => {
      const k = getStreamKeyForTeam(m.team);
      if (k === "chair") return;
      sums[k] += Number(m.attendanceCount || 0);
      counts[k] += 1;
    });
    const avgs = {};
    let totalSum = 0;
    let totalCnt = 0;
    ["mc", "backstage", "reception"].forEach((k) => {
      avgs[k] = counts[k] ? sums[k] / counts[k] : 0;
      totalSum += sums[k];
      totalCnt += counts[k];
    });
    const clubAvg = totalCnt ? totalSum / totalCnt : 1;
    const eq = { chair: 1 };
    ["mc", "backstage", "reception"].forEach((k) => {
      if (!avgs[k] || avgs[k] >= clubAvg) eq[k] = 1;
      else eq[k] = Math.min(1.4, Math.max(1, clubAvg / avgs[k]));
    });
    return eq;
  }

  function computeMemberRingStatus(m) {
    if (!m) {
      return { tier: "none", progress: 0, totalRatio: 0, isSilverFull: false, isGoldFull: false, leadEligible: false, chairEligible: false, electionUnlocked: false, effective: 0, targetSilver: 8, targetGold: 12 };
    }
    const rawCredits = Number(m.attendanceCount || 0);
    const streamEq = computeStreamEqualiserMap()[getStreamKeyForTeam(m.team)] || 1;
    const effective = rawCredits * streamEq;
    // Pro-rata auto-scaling for late joiners (e.g. Oct F1 cohort, floor 0.67x -> ~2.7/5.4/8.0)
    const enrolFactor = typeof m.enrolFactor === "number" ? Math.min(1, Math.max(0.67, m.enrolFactor)) : 1;
    // Full-year two-tier cadence: 4 Bronze -> 8 Full Silver (Team Lead/Deputy) -> 12 Full Gold (Chair)
    const step = 4 * enrolFactor;
    const t1 = step;
    const t2 = step * 2;
    const t3 = step * 3;
    const noShows = Number(m.noShowCount || 0);
    const form = getMemberFormNumber(m);
    const isReturningCandidate = form >= 1 && form <= 4;
    const isSilverFull = effective >= t2 - 0.001;
    const isGoldFull = effective >= t3 - 0.001;
    const leadEligible = isSilverFull && noShows <= 1 && isReturningCandidate;
    const chairEligible = isGoldFull && noShows <= 1 && isReturningCandidate;
    const electionUnlocked = leadEligible || chairEligible;

    if (effective <= 0) {
      return { tier: "none", progress: 0, totalRatio: 0, isSilverFull: false, isGoldFull: false, leadEligible: false, chairEligible: false, electionUnlocked: false, effective: 0, targetSilver: t2, targetGold: t3 };
    }
    if (effective <= t1) {
      return {
        tier: "bronze",
        progress: Math.min(1, effective / t1),
        totalRatio: Math.min(1, effective / t3),
        isSilverFull: false,
        isGoldFull: false,
        leadEligible: false,
        chairEligible: false,
        electionUnlocked: false,
        effective,
        targetSilver: t2,
        targetGold: t3
      };
    }
    if (effective <= t2) {
      return {
        tier: "silver",
        progress: Math.min(1, (effective - t1) / step),
        totalRatio: Math.min(1, effective / t3),
        isSilverFull,
        isGoldFull: false,
        leadEligible,
        chairEligible: false,
        electionUnlocked,
        effective,
        targetSilver: t2,
        targetGold: t3
      };
    }
    const goldProg = Math.min(1, (effective - t2) / step);
    return {
      tier: "gold",
      progress: goldProg,
      totalRatio: Math.min(1, effective / t3),
      isSilverFull: true,
      isGoldFull,
      leadEligible,
      chairEligible,
      electionUnlocked,
      effective,
      targetSilver: t2,
      targetGold: t3
    };
  }

  function computeCoreProgress(m) {
    return computeMemberRingStatus(m).totalRatio;
  }

  function isStudentGroupLead(m) {
    if (!m) return false;
    return Boolean(
      (m.role && (m.role.includes("正隊長") || m.role.includes("副隊長"))) ||
      m.adminRole === "Co-Lead" ||
      m.adminRole === "Group Lead"
    );
  }

  function getStudentAvatarRole(m, eventId = "") {
    if (!m) return "member";
    const ev = eventId ? state.events.find((e) => e.id === eventId) : null;
    if (m.team === "主席" || m.adminRole === "Event Lead" || (ev && getEventLeadIds(ev).includes(m.id))) {
      return "event-lead";
    }
    if (isStudentGroupLead(m)) {
      return "group-lead";
    }
    return "member";
  }

  function memberRoleRank(m, eventId = "") {
    if (!m) return 99;
    const ev = eventId ? state.events.find((e) => e.id === eventId) : null;
    if (m.team === "主席" || m.adminRole === "Event Lead" || (ev && getEventLeadIds(ev).includes(m.id))) return 0;
    if (m.role && m.role.includes("正隊長")) return 1;
    if (m.role && m.role.includes("副隊長")) return 2;
    if (m.adminRole === "Co-Lead" || m.adminRole === "Group Lead") return 2;
    return 3;
  }

  function compareMembersByRole(a, b, eventId = "") {
    const ra = memberRoleRank(a, eventId);
    const rb = memberRoleRank(b, eventId);
    if (ra !== rb) return ra - rb;
    const pa = computeCoreProgress(a);
    const pb = computeCoreProgress(b);
    if (Math.abs(pb - pa) > 0.001) return pb - pa;
    return String(a?.id || "").localeCompare(String(b?.id || ""));
  }

  function sortRosterEntries(entries, eventId = "") {
    return (entries || []).slice().sort((ea, eb) => {
      const ma = getMember(typeof ea === "string" ? ea : ea.id);
      const mb = getMember(typeof eb === "string" ? eb : eb.id);
      return compareMembersByRole(ma, mb, eventId);
    });
  }

  function displayDutyRole(role) {
    let s = String(role || "").trim();
    if (!s) return "";
    s = s.replace(/[（(][^）)]*(?:隊|隊長|主席|Core)[^）)]*[）)]/g, "").trim();
    s = s.replace(/^(?:正隊長|副隊長|隊長|主席)\s*[/·、]\s*/g, "").trim();
    if (s === "正隊長跟進") return "現場跟進";
    if (s === "副隊長統籌") return "現場統籌";
    if (s === "副隊長支援") return "現場支援";
    if (s === "正隊長" || s === "副隊長") return "現場統籌";
    if (s === "Core 資深司儀") return "主持";
    return s;
  }

  function getViewerOwnTeamName() {
    if (isCoLead()) return getCoLeadTeamName();
    if (isMember()) {
      const m = getMember(getCurrentActorId());
      return m ? m.team : "";
    }
    return "";
  }

  function canOperateTeamAttendance(team) {
    if (canManageEvents()) return true;
    if (isCoLead()) {
      return displayTeamName(team.teamName, team.teamId) === getCoLeadTeamName();
    }
    return false;
  }

  function getScopedTeamEntries(ev, team) {
    const teamLabel = displayTeamName(team.teamName, team.teamId);
    const onDuty = sortRosterEntries(team.members.filter((m) => m.onDuty), ev.id);
    if (canManageEvents()) return onDuty;
    const ownTeam = getViewerOwnTeamName();
    if (ownTeam && teamLabel === ownTeam) return onDuty;
    // Other teams: show ONLY Group Leads (never junior members of other teams!)
    const onDutyLeads = onDuty.filter((entry) => isStudentGroupLead(getMember(entry.id)));
    if (onDutyLeads.length) return onDutyLeads;
    return sortRosterEntries(getTeamCoLeads(teamLabel), ev.id).map((m) => ({
      id: m.id,
      role: "現場統籌",
      onDuty: true,
      status: "attended"
    }));
  }

  function getScopedZoneMemberIds(ev, zoneOrShift) {
    const leadId = zoneOrShift.contactId || "";
    const rawIds = Array.from(new Set([
      ...(leadId ? [leadId] : []),
      ...(zoneOrShift.claimedIds || [])
    ]));
    const sorted = sortRosterEntries(rawIds, ev.id);
    if (canManageEvents()) return sorted;
    const actorId = getCurrentActorId();
    const isOwn = leadId === actorId || (zoneOrShift.claimedIds || []).includes(actorId);
    if (isOwn) return sorted;
    // Other zones/shifts: show Lead icon(s) only!
    const leadOnly = sorted.filter((id) => id === leadId || isStudentGroupLead(getMember(id)));
    return leadOnly.length ? leadOnly : sorted.slice(0, 1);
  }

  function renderAvatar(kind, id, size = "sm", opts = {}) {
    const sizes = {
      sm: { box: 34, r: 15.2, sw: 1.6 },
      chip: { box: 38, r: 17.2, sw: 1.6 },
      trigger: { box: 36, r: 16.2, sw: 1.6 },
      md: { box: 46, r: 21.0, sw: 2.0 },
      xl: { box: 56, r: 26.0, sw: 2.0 }
    };
    const cfg = sizes[size] || sizes.sm;

    if (kind === "teacher") {
      const tc = getTeacher(id) || SEED_TEACHERS_BY_CODE.get(id);
      const isInternal = isInternalCaTeacher(tc);
      const glyph = resolveSmartAvatarGlyph("teacher", id, opts.fallbackName || "");
      return `<span class="ca-avatar ca-avatar-${size} is-teacher ${isInternal ? "teacher-internal" : "teacher-external"}" aria-hidden="true"><span class="ca-avatar-core">${esc(glyph)}</span></span>`;
    }

    const m = opts.memberObj || (opts.overrideName ? { id, name: opts.overrideName, team: "", rank: "member" } : (getMember(id) || SEED_MEMBERS_BY_ID.get(id)));
    const glyph = opts.memberObj
      ? (getMember(id)?.name === opts.memberObj.name ? resolveSmartAvatarGlyph("student", id, opts.memberObj.name) : surnameOf(opts.memberObj.name))
      : (opts.overrideName ? surnameOf(opts.overrideName) : resolveSmartAvatarGlyph("student", id, opts.fallbackName || (m ? m.name : "")));
    const roleKind = getStudentAvatarRole(m, opts.eventId || "");
    const teamColor = getTeamColor(m ? m.team : "");
    const ringState = computeMemberRingStatus(m);
    const progress = ringState.progress;
    const cx = cfg.box / 2;
    const circ = 2 * Math.PI * cfg.r;
    const dashOffset = circ * (1 - progress);
    const isFull = progress >= 0.999;
    const ringStrokeVar = ringState.tier === "bronze"
      ? "var(--ca-ring-bronze)"
      : ringState.tier === "silver"
        ? "var(--ca-ring-silver)"
        : (ringState.isGoldFull ? "var(--ca-ring-gold-full)" : "var(--ca-ring-gold)");
    // Counter-clockwise starting strictly from 12:00 (12 -> 9 -> 6 -> 3 -> 12)
    const ccwTransform = `translate(${cfg.box} 0) scale(-1 1) rotate(-90 ${cx} ${cx})`;

    // stroke-ok: circular student progression ring unfilled track
    const trackCircle = `<circle cx="${cx}" cy="${cx}" r="${cfg.r}" fill="none" stroke="var(--ca-ring-track)" stroke-width="${cfg.sw}" />`;
    // stroke-ok: circular student Bronze->Silver->Gold progression ring arc counter-clockwise from 12 o'clock
    const progCircle = progress > 0.005 ? `<circle cx="${cx}" cy="${cx}" r="${cfg.r}" fill="none" stroke="${ringStrokeVar}" stroke-width="${(ringState.isGoldFull || (ringState.tier === "silver" && ringState.isSilverFull)) ? (cfg.sw + 0.25) : cfg.sw}" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" ${isFull ? "" : 'stroke-linecap="round"'} transform="${ccwTransform}" />` : "";

    return `<span class="ca-avatar ca-avatar-${size} role-${roleKind}" style="--avatar-team:${teamColor};" data-ring-tier="${ringState.tier}" data-ring-unlocked="${ringState.chairEligible ? "chair" : (ringState.leadEligible ? "lead" : (ringState.isGoldFull ? "1" : "0"))}" data-core-progress="${Math.round(ringState.totalRatio * 100)}" aria-hidden="true"><svg class="ca-avatar-ring" viewBox="0 0 ${cfg.box} ${cfg.box}" width="${cfg.box}" height="${cfg.box}">${trackCircle}${progCircle}</svg><span class="ca-avatar-core">${esc(glyph)}</span></span>`;
  }

  function teamIconFor(teamIdOrName) {
    const raw = String(teamIdOrName || "").trim();
    const color = getTeamColor(raw);
    let base = ICONS.hand;
    if (raw === "主席") base = ICONS.star;
    else if (raw.startsWith("mc") || raw.includes("司儀")) base = ICONS.mic;
    else if (raw.startsWith("bs") || raw.includes("後台")) base = ICONS.stage;
    return base.replace("<svg ", `<svg style="color:${color};" `);
  }

  function getTeamCoLeads(teamName) {
    return state.members.filter((m) => m.team === teamName && isStudentGroupLead(m));
  }

  function getChairs() {
    return state.members.filter((m) => m.team === "主席");
  }

  function getInternalCaTeachers() {
    return state.teachers.filter((t) => isInternalCaTeacher(t));
  }

  function cleanEventTitle(ev) {
    if (!ev) return "";
    if (getActiveLocale() === "en" && ev.nameEn) return String(ev.nameEn);
    return String(ev.name || "").replace(/\s*\d+(?:–\d+)?\/\d+$/, "");
  }

  function inferEndDateIso(ev) {
    if (!ev) return "";
    if (ev.endDateIso) return ev.endDateIso;
    if (ev.dateIso && ev.dateStamp) {
      const m = String(ev.dateStamp).match(/^(\d{1,2})[–-](\d{1,2})\/(\d{1,2})\/(\d{2})$/);
      if (m) {
        const year = ev.dateIso.slice(0, 4);
        const mm = m[3].padStart(2, "0");
        const dd = m[2].padStart(2, "0");
        return `${year}-${mm}-${dd}`;
      }
    }
    return "";
  }

  function formatDateRangeMeta(startIso, endIso) {
    if (I18N) return I18N.fmtDateRangeMeta(startIso, endIso);
    return { dateShort: startIso || "TBD", dateStamp: startIso || "TBD", date: startIso || "TBD" };
  }

  function getEventShortDate(ev) {
    if (!ev) return "";
    if (ev.dateIso) return formatDateRangeMeta(ev.dateIso, inferEndDateIso(ev)).dateShort;
    return ev.dateShort || "";
  }

  function recordEventSnapshot(ev, summary) {
    if (!ev || !ev.id) return;
    if (!Array.isArray(state.eventSnapshots[ev.id])) state.eventSnapshots[ev.id] = [];
    const actor = getCurrentPersonaObj();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    state.eventSnapshots[ev.id].unshift({
      id: "snap-" + Date.now() + "-" + Math.floor(Math.random() * 1000),
      at: Date.now(),
      timeLabel: `${hh}:${mm}`,
      actorId: actor.code,
      actorName: actor.name,
      summary: summary || t("editEvent"),
      snapshot: clone(ev)
    });
    if (state.eventSnapshots[ev.id].length > 10) {
      state.eventSnapshots[ev.id].length = 10;
    }
  }

  function restoreEventSnapshot(evId, snapId) {
    const snaps = state.eventSnapshots[evId] || [];
    const entry = snaps.find((s) => s.id === snapId);
    const evIdx = state.events.findIndex((e) => e.id === evId);
    if (!entry || evIdx < 0) return false;
    const currentEv = state.events[evIdx];
    const restored = clone(entry.snapshot);
    // Preserve live attendance on dutyTeams and corePosts
    if (Array.isArray(currentEv.dutyTeams) && Array.isArray(restored.dutyTeams)) {
      const liveStatus = new Map();
      currentEv.dutyTeams.forEach((dt) => (dt.members || []).forEach((m) => liveStatus.set(m.id, m.status)));
      restored.dutyTeams.forEach((dt) => (dt.members || []).forEach((m) => {
        if (liveStatus.has(m.id)) m.status = liveStatus.get(m.id);
      }));
    }
    if (Array.isArray(currentEv.corePosts) && Array.isArray(restored.corePosts)) {
      const liveCore = new Map(currentEv.corePosts.map((c) => [c.id, c.status]));
      restored.corePosts.forEach((c) => {
        if (liveCore.has(c.id)) c.status = liveCore.get(c.id);
      });
    }
    state.events[evIdx] = restored;
    return true;
  }

  function isDraftDirty() {
    if (!state.editMode || !state.draft || !state.draftInitialJson) return false;
    try {
      return JSON.stringify(state.draft) !== state.draftInitialJson;
    } catch {
      return false;
    }
  }

  function isEditorDirty() {
    if (!state.eventEditor || !state.editorInitialJson) return false;
    try {
      return JSON.stringify(state.eventEditor) !== state.editorInitialJson;
    } catch {
      return false;
    }
  }

  function openConfirmDialog({ title, msg, confirmLabel, cancelLabel, danger = false, onConfirm }) {
    state.sheetStack = [];
    state.modal = {
      type: "confirm",
      title,
      msg,
      confirmLabel: confirmLabel || t("confirm"),
      cancelLabel: cancelLabel || t("cancel"),
      danger,
      onConfirm
    };
    renderModal();
  }

  function buildEventNoticesText(ev) {
    const nf = ev.noticeFields || { time: ev.assembly, venue: ev.venue, contact: ev.lead };
    const reminder = getLatestReminder(ev.category);
    const coLeadMsg = [
      `【${cleanEventTitle(ev)}｜隊長通知】`,
      `日期：${ev.date}`,
      `集合：${nf.time}（${nf.venue}）`,
      `對接老師：${eventTeachersList(ev).join(" / ")}`,
      `上次提醒：${reminder ? reminder.fix : "核對集合時間、地點及聯絡人"}`,
      `請於今日 21:00 前確認當值名單並轉發組員通知。`
    ].join("\n");
    const memberMsg = [
      `【${cleanEventTitle(ev)}｜當值通知】`,
      `集合：${ev.date} ${nf.time} 於 ${nf.venue}（聯絡：${nf.contact}）`,
      `請開啟 Event Centre 查看個人卡；如需請假請於 48 小時前報備。`
    ].join("\n");
    return `${coLeadMsg}\n\n---\n\n${memberMsg}`;
  }

  function getExportCtx() {
    return {
      events: state.events,
      members: state.members,
      teachers: state.teachers,
      issues: state.issues,
      praises: state.praises,
      getMember,
      getTeacher,
      cleanEventTitle,
      eventTeachersList,
      composeBriefOperations,
      getScriptBlocks,
      getEventEnabledModules,
      buildEclassRosterText,
      buildEventNoticesText,
      computeKpis
    };
  }

  function formatCredShareMessage(code, pwd, isTeacherAccount = false) {
    const url = "https://ca.tmcss.edu.hk";
    if (I18N && I18N.resolveLocale() === "zh-HK") {
      return [
        "CA 活動中心登入資料",
        `網址：${url}`,
        `帳戶：${code}`,
        `密碼：${pwd}`,
        isTeacherAccount ? "（首次登入後可於右上角更改密碼）" : ""
      ].filter(Boolean).join("\n");
    }
    return [
      "CA Event Centre Sign-In",
      `URL: ${url}`,
      `Account: ${code}`,
      `Password: ${pwd}`,
      isTeacherAccount ? "(You can change your password after signing in.)" : ""
    ].filter(Boolean).join("\n");
  }

  function formatShortDate(isoStr) {
    if (!isoStr) return "";
    const m = String(isoStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${m[3]}/${m[2]}/${m[1].slice(-2)}`;
    return String(isoStr);
  }

  function getDatedSessionMeta(ev, sh) {
    const baseLabel = String(sh.label || "").trim();
    const shortPart = baseLabel.replace(/\s*·.*$/, "").trim();
    const timePart = baseLabel.includes("·") ? baseLabel.split("·").slice(1).join("·").trim() : "";

    if (!ev || !ev.dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(ev.dateIso)) {
      return { full: baseLabel, short: shortPart || baseLabel };
    }

    const [y, m, d] = ev.dateIso.split("-").map(Number);
    let offset = 0;
    const idLow = String(sh.id || "").toLowerCase();
    const lblLow = shortPart.toLowerCase();
    if (idLow.startsWith("sat") || lblLow.startsWith("sat")) offset = 1;
    else if (idLow.startsWith("sun") || lblLow.startsWith("sun")) offset = 2;

    const dt = new Date(y, m - 1, d + offset);
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const datedShort = /^\d{2}\/\d{2}/.test(shortPart) ? shortPart : `${dd}/${mm} ${shortPart}`;
    const datedFull = timePart ? `${datedShort} · ${timePart}` : datedShort;
    return { full: datedFull, short: datedShort };
  }

  function eventDetailHeading(ev) {
    const stamp = ev.dateStamp || formatDateRangeMeta(ev.dateIso, inferEndDateIso(ev)).dateStamp;
    return `${stamp} ｜ ${cleanEventTitle(ev)}`;
  }

  function eventTeachersList(ev) {
    if (Array.isArray(ev.teacherCodes) && ev.teacherCodes.length) return ev.teacherCodes;
    return ["LFL"];
  }

  function ensureChineseSentence(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return "";
    return /[。！？.!?]$/.test(trimmed) ? trimmed : `${trimmed}。`;
  }

  function composeBriefOperations(brief) {
    if (!brief) return "";
    const sanitize = (txt) => String(txt || "").replace(/Core\s*資深司儀/g, "司儀 A 隊");
    if (typeof brief.operations === "string" && brief.operations.trim()) {
      return sanitize(brief.operations.trim());
    }
    const p1 = ensureChineseSentence(brief.staffEquip);
    const p2 = [brief.authority, brief.contingency]
      .map(ensureChineseSentence)
      .filter(Boolean)
      .join("");
    return sanitize([p1, p2].filter(Boolean).join("\n\n"));
  }

  function getScriptBlocks(ev) {
    if (ev.script && Array.isArray(ev.script.blocks) && ev.script.blocks.length) {
      return ev.script.blocks;
    }
    const scriptObj = ev.script || {
      opening: `各位老師、各位同學，早晨。今日早會將進行${cleanEventTitle(ev)}，謹代表學校恭請${ev.guest || "主禮嘉賓"}上台頒發獎項。`,
      handoverNote: "",
      closing: `再次恭喜以上各位得獎同學，亦多謝${ev.guest || "主禮嘉賓"}頒獎。`
    };
    const rounds = ev.awardRounds || [];
    const blocks = [];

    if (scriptObj.opening !== undefined) {
      blocks.push({ id: "blk-opening", type: "line", label: "Opening", text: scriptObj.opening || "", removable: false });
    }

    rounds.forEach((round, idx) => {
      if (scriptObj.handoverNote && idx === Math.min(2, rounds.length - 1)) {
        blocks.push({ id: "blk-stage-handover", type: "stage", text: scriptObj.handoverNote, removable: true });
      }
      const leadIn = round.leadIn || `以下頒發${round.title.replace(/^第[一二三四五]輪：/, "")}，請下列獲獎同學上台領獎：`;
      blocks.push({
        id: `blk-round-${round.id}`,
        type: "round",
        roundId: round.id,
        roundTitle: round.title,
        text: leadIn,
        removable: false
      });
    });

    if (rounds.length === 0 && scriptObj.handoverNote) {
      blocks.push({ id: "blk-stage-handover", type: "stage", text: scriptObj.handoverNote, removable: true });
    }

    if (scriptObj.closing !== undefined) {
      blocks.push({ id: "blk-closing", type: "line", label: "Closing", text: scriptObj.closing || "", removable: false });
    }

    return blocks;
  }

  function showToast(message, undoFn, tone = "ok", actionLabel = "") {
    const el = document.getElementById("toast");
    if (!el) return;
    state.lastUndo = undoFn || null;
    clearTimeout(state.toastTimer);
    const iconSvg = tone === "warn" ? ICONS.alert : (tone === "info" ? ICONS.info : ICONS.check);
    const btnText = actionLabel || t("undo");
    el.innerHTML = `<span class="toast-icon ${tone}" aria-hidden="true">${iconSvg}</span><span>${esc(message)}</span>${undoFn ? `<button type="button" class="toast-undo" data-action="undo-toast">${esc(btnText)}</button>` : ""}`;
    try {
      if (typeof el.showPopover === "function") {
        if (el.matches(":popover-open")) el.hidePopover();
        el.showPopover();
      }
    } catch {}
    el.classList.add("show");
    state.toastTimer = setTimeout(() => {
      el.classList.remove("show");
      try {
        if (typeof el.hidePopover === "function" && el.matches(":popover-open")) el.hidePopover();
      } catch {}
      state.lastUndo = null;
    }, undoFn ? 5200 : 2600);
  }

  async function copyText(text, label, customToast) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
      showToast(customToast || t("toastCopied", { label }));
    } catch {
      showToast(customToast || t("toastCopied", { label }));
    }
  }

  function triggerInstantRosterCopy(scope, copyKey) {
    const text = buildEclassRosterText(scope);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
    } catch {}
    closeOpenPopovers();
    clearTimeout(state.copiedTimer);
    state.copiedKey = copyKey;
    render();
    showToast(t("toastCopied", { label: t("dutyRoster") }));
    state.copiedTimer = setTimeout(() => {
      state.copiedKey = "";
      render();
    }, 2000);
  }

  function getEventRosterIds(ev) {
    const ids = new Set();
    if (ev.dutyTeams) ev.dutyTeams.forEach((t) => t.members.filter((m) => m.onDuty).forEach((m) => ids.add(m.id)));
    if (ev.corePosts) ev.corePosts.forEach((c) => ids.add(c.id));
    if (ev.poolShifts) ev.poolShifts.forEach((s) => s.claimedIds.forEach((id) => ids.add(id)));
    if (ev.dayShifts) ev.dayShifts.forEach((d) => d.zones.forEach((z) => z.claimedIds.forEach((id) => ids.add(id))));
    return Array.from(ids);
  }

  function getStudentEventAssignments(memberId) {
    const list = [];
    state.events.forEach((ev) => {
      const ds = getEventShortDate(ev);
      if (ev.leadId === memberId) {
        list.push({ eventId: ev.id, eventName: cleanEventTitle(ev), dateShort: ds, time: ev.assembly, venue: ev.venue, role: t("eventLead") });
      }
      if (ev.dutyTeams) {
        ev.dutyTeams.forEach((tm) => {
          const found = tm.members.find((m) => m.id === memberId && m.onDuty);
          if (found) list.push({ eventId: ev.id, eventName: cleanEventTitle(ev), dateShort: ds, time: ev.assembly, venue: ev.venue, role: found.role });
        });
      }
      if (ev.corePosts) {
        const found = ev.corePosts.find((c) => c.id === memberId);
        if (found) list.push({ eventId: ev.id, eventName: cleanEventTitle(ev), dateShort: ds, time: ev.assembly, venue: ev.venue, role: found.role });
      }
      if (ev.poolShifts) {
        ev.poolShifts.forEach((s) => {
          if (s.claimedIds.includes(memberId)) {
            list.push({ eventId: ev.id, eventName: cleanEventTitle(ev), dateShort: ds, time: s.time, venue: s.venue, role: s.title });
          } else if (s.leaveIds && s.leaveIds.includes(memberId)) {
            list.push({ eventId: ev.id, eventName: cleanEventTitle(ev), dateShort: ds, time: s.time, venue: s.venue, role: `${s.title} (${t("attLeave")})` });
          }
        });
      }
      if (ev.dayShifts) {
        ev.dayShifts.forEach((d) => {
          const meta = getDatedSessionMeta(ev, d);
          d.zones.forEach((z) => {
            if (z.claimedIds.includes(memberId)) {
              list.push({ eventId: ev.id, eventName: `${cleanEventTitle(ev)} · ${meta.short}`, dateShort: ds, time: z.time, venue: z.venue, role: z.title });
            }
          });
        });
      }
    });
    return list;
  }

  function getTeacherEventAssignments(code) {
    const list = [];
    state.events.forEach((ev) => {
      const codes = eventTeachersList(ev);
      if (codes.includes(code)) {
        const isCa = code === "LFL" || code === "LCY" || code === "THY";
        list.push({
          eventId: ev.id,
          eventName: cleanEventTitle(ev),
          dateShort: getEventShortDate(ev),
          time: ev.assembly,
          venue: ev.venue,
          role: isCa ? t("caTeachers") : t("hostTeachers")
        });
      }
    });
    return list;
  }

  function getLatestReminder(category) {
    const matches = state.issues.filter((i) => i.category === category);
    return matches.length ? matches[matches.length - 1] : null;
  }

  function computeKpis() {
    const allStudents = state.members.slice();
    const totalStudents = allStudents.length || 1;
    const tourCompleted = allStudents.filter((m) => m.campusTour);
    const tourPending = allStudents.filter((m) => !m.campusTour);
    const growthCompleted = allStudents.filter((m) => m.growthLogged);
    const growthPending = allStudents.filter((m) => !m.growthLogged);
    const praisedEventIds = new Set(state.praises.map((p) => p.eventId));
    const praisedEventsList = state.events.filter((ev) => praisedEventIds.has(ev.id));
    const ledEventsList = state.events.filter((ev) => {
      const leads = getEventLeadIds(ev);
      return leads.some((id) => {
        const m = getMember(id) || SEED_MEMBERS_BY_ID.get(id);
        return Boolean(m && (m.team === "主席" || m.adminRole === "Event Lead" || isStudentGroupLead(m)));
      });
    });
    const totalEvents = state.events.length || 1;
    return {
      totalStudents,
      praiseTotal: state.praises.length,
      praisedEvents: praisedEventsList.length,
      praisedEventsList,
      totalEvents,
      tourCount: tourCompleted.length,
      tourPct: Math.round((tourCompleted.length / totalStudents) * 100),
      tourCompleted,
      tourPending,
      growthCount: growthCompleted.length,
      growthPct: Math.round((growthCompleted.length / totalStudents) * 100),
      growthCompleted,
      growthPending,
      ledEventsCount: ledEventsList.length,
      ledEventsList,
      ledEventsPct: Math.round((ledEventsList.length / totalEvents) * 100)
    };
  }

  function buildEclassRosterText(scope) {
    if (scope && state.events.some((e) => e.id === scope)) {
      const ev = state.events.find((e) => e.id === scope);
      const ids = getEventRosterIds(ev);
      const rows = ids.map((id) => {
        const m = getMember(id);
        let role = m ? m.team : "";
        if (ev.dutyTeams) {
          ev.dutyTeams.forEach((tm) => {
            const f = tm.members.find((x) => x.id === id && x.onDuty);
            if (f) role = f.role;
          });
        }
        if (ev.corePosts) {
          const c = ev.corePosts.find((x) => x.id === id);
          if (c) role = c.role;
        }
        return m ? `${m.cls} ${String(m.no).padStart(2, "0")}  ${m.name}  （${role}）` : "";
      }).filter(Boolean);
      return [`【${cleanEventTitle(ev)} CA 當值名單】`, `日期：${ev.date}　集合：${ev.assembly}　地點：${ev.venue}`, ...rows].join("\n");
    }
    const list = (scope === "All" || scope === "AllPeople" || scope === "Students")
      ? state.members.slice()
      : (scope === "Leadership"
        ? state.members.filter((m) => m.team === "主席" || isStudentGroupLead(m))
        : state.members.filter((m) => m.team === scope));
    const rows = list.map((m) => `${m.cls} ${String(m.no).padStart(2, "0")}  ${m.name}  （${m.team} ${m.role}）`);
    return [`【CA 名單：${I18N ? I18N.fmtFilterLabel(scope) : scope}（${rows.length} 人）】`, ...rows].join("\n");
  }

  function exportAnnualCsv() {
    if (EXPORTS) {
      const res = EXPORTS.exportAnnualCsv(getExportCtx());
      showToast(t("toastExportedFile", { file: res.filename }));
    }
  }

  // ===== REUSABLE COMPACT PERSON CHIPS & TOP-BAR CONTROLS =====

  // Pure Icon-Only Person Button (Zero Outer Halo, Zero Code Clutter, 44x44 Tap Target)
  function renderPersonChip(kind, id, opts = {}) {
    const size = opts.size || "chip";
    if (kind === "teacher") {
      const code = String(id || "").trim();
      const t = getTeacher(code);
      const label = t ? `${code} ${displayTeacherName(t)}` : code;
      return `
        <button type="button" class="avatar-icon-btn" data-action="inspect-person" data-person-kind="teacher" data-person-id="${esc(code)}" data-event-context="${esc(opts.eventId || "")}" aria-label="${esc(label)}" title="${esc(label)}">
          ${renderAvatar("teacher", code, size)}
        </button>
      `;
    }
    const m = getMember(id);
    const code = m ? m.id : String(id || "");
    const label = m ? `${code} ${m.name}` : code;
    return `
      <button type="button" class="avatar-icon-btn" data-action="inspect-person" data-person-kind="student" data-person-id="${esc(code)}" data-event-context="${esc(opts.eventId || "")}" aria-label="${esc(label)}" title="${esc(label)}">
        ${renderAvatar("student", code, size, { eventId: opts.eventId || "" })}
      </button>
    `;
  }

  // Named Person Row Inside Group Info Sheet (Clean Hoverable Row: [Avatar] Full Name, ZERO Code & ZERO Pill Wrapper)
  function renderGroupMemberRow(kind, id, opts = {}) {
    if (kind === "teacher") {
      const code = String(id || "").trim();
      const t = getTeacher(code);
      const name = t ? displayTeacherName(t) : code;
      return `
        <button type="button" class="group-member-row" data-action="inspect-person" data-person-kind="teacher" data-person-id="${esc(code)}" aria-label="${esc(name)}">
          ${renderAvatar("teacher", code, "sm")}
          <span class="group-member-name">${esc(name)}</span>
        </button>
      `;
    }
    const m = getMember(id);
    const code = m ? m.id : String(id || "");
    const name = m ? m.name : code;
    return `
      <button type="button" class="group-member-row" data-action="inspect-person" data-person-kind="student" data-person-id="${esc(code)}" data-event-context="${esc(opts.eventId || "")}" aria-label="${esc(name)}">
        ${renderAvatar("student", code, "sm", { eventId: opts.eventId || "" })}
        <span class="group-member-name">${esc(name)}</span>
      </button>
    `;
  }

  function renderBriefContactValue(ev) {
    const raw = String((ev.brief && ev.brief.contact) || "").trim();
    if (!raw) return `<span class="brief-fact-value">—</span>`;

    const seen = new Set();
    const chips = [];
    const tokens = raw.match(/\b[1-6][A-Z]\d{2}\b|\b[A-Z]{2,4}\d?\b/g) || [];
    tokens.forEach((tok) => {
      if (seen.has(tok)) return;
      if (getMember(tok)) {
        seen.add(tok);
        chips.push(renderPersonChip("student", tok, { eventId: ev.id, surface: true }));
      } else if (getTeacher(tok)) {
        seen.add(tok);
        chips.push(renderPersonChip("teacher", tok, { eventId: ev.id, surface: true }));
      }
    });

    if (chips.length) {
      return `<div class="person-chips">${chips.join("")}</div>`;
    }
    return `<span class="brief-fact-value">${esc(raw)}</span>`;
  }

  function renderAttendanceStatusControl(value, targetMeta, interactive = true) {
    const current = ATTENDANCE_OPTIONS.find((o) => o.value === value) || ATTENDANCE_OPTIONS[0];
    const iconSvg = ICONS[current.icon] || ICONS.check;
    const lbl = I18N ? I18N.fmtAttendanceLabel(current.value) : current.label;
    if (!interactive) {
      return `
        <span class="status-icon-static" role="img" aria-label="${esc(lbl)}" title="${esc(lbl)}">
          <span class="status-icon-badge ${current.tone}">${iconSvg}</span>
        </span>
      `;
    }
    return `
      <button type="button" class="status-icon-btn" data-action="open-attendance-menu" ${targetMeta} aria-label="${esc(lbl)}" title="${esc(lbl)}">
        <span class="status-icon-badge ${current.tone}">${iconSvg}</span>
      </button>
    `;
  }

  function renderAttendancePopover() {
    const currentVal = state.attendanceTarget ? state.attendanceTarget.currentStatus : "";
    return `
      <div id="attendance-popover" class="float-popover" popover data-anchor-align="end" style="min-inline-size:184px;">
        ${ATTENDANCE_OPTIONS.map((opt) => {
          const isCurrent = opt.value === currentVal;
          const lbl = I18N ? I18N.fmtAttendanceLabel(opt.value) : opt.label;
          return `
            <button type="button" class="menu-item ${isCurrent ? "active" : ""}" data-action="pick-attendance-status" data-status="${opt.value}">
              <span class="menu-item-lead">
                <span class="status-icon-badge ${opt.tone}" style="inline-size:26px;block-size:26px;">${ICONS[opt.icon]}</span>
                <span>${esc(lbl)}</span>
              </span>
              ${isCurrent ? ICONS.check : ""}
            </button>
          `;
        }).join("")}
      </div>
    `;
  }

  function renderMemberPickerPopover() {
    return `<div id="member-picker-popover" class="float-popover" popover data-anchor-align="end" style="min-inline-size:176px;"></div>`;
  }

  function renderEditPill(action, label = "") {
    const txt = label || t("edit");
    return `
      <button type="button" class="glass-circle" data-action="${action}" aria-label="${esc(txt)}" title="${esc(txt)}">
        ${ICONS.edit}
      </button>
    `;
  }

  function renderDoneButton(action, label = "") {
    const txt = label || t("done");
    return `<button type="button" class="bar-done" data-action="${action}">${esc(txt)}</button>`;
  }

  function renderAccountTrigger(idAttr) {
    const p = getCurrentPersonaObj();
    const kind = (p.id === "teacher" || p.id === "host") ? "teacher" : "student";
    return `
      <button type="button" id="${idAttr}" class="glass-circle account-trigger" popovertarget="account-menu" data-popover-align="end" aria-label="${esc(`${t("accountLabel")}: ${p.name}`)}">
        ${renderAvatar(kind, p.code, "trigger")}
      </button>
    `;
  }

  // Events Root: Calm Top Bar ([Members] · [Account Avatar]); + paired strictly with bottom Search pill
  function renderWorkspaceRootActions(suffix) {
    if (canManageEvents() || isCoLead()) {
      return `
        <button type="button" class="glass-circle" data-action="go-screen" data-screen="members" aria-label="${esc(t("members"))}" title="${esc(t("members"))}">
          ${ICONS.people}
        </button>
        ${renderAccountTrigger(`account-trigger-${suffix}`)}
      `;
    }
    return renderAccountTrigger(`account-trigger-${suffix}`);
  }

  function getPageMenuItems(ev, effectiveScreen) {
    if (effectiveScreen === "script" && ev) {
      return [
        { action: "export-script-cue-cards", icon: ICONS.card, label: t("exportCueCards") },
        { action: "export-script-a4-pdf", icon: ICONS.doc, label: t("exportFullPdf") },
        { action: "export-script-docx", icon: ICONS.download, label: t("exportWord") }
      ];
    }
    if (effectiveScreen === "members") {
      if (canManageEvents()) {
        return [
          { action: "export-attendance", icon: ICONS.list, label: t("exportAttendance") },
          { action: "export-csv", icon: ICONS.sheet, label: t("exportAnnualCsv") },
          { action: "export-all-zip", icon: ICONS.download, label: t("exportAll") }
        ];
      }
      if (isCoLead()) {
        return [
          { action: "export-team-attendance", icon: ICONS.list, label: t("exportTeamAttendance") }
        ];
      }
    }
    return [];
  }

  function renderExportPopoverTrigger(label) {
    return `
      <button type="button" id="export-menu-trigger" class="glass-circle" popovertarget="page-menu" data-popover-align="end" aria-label="${esc(label)}" title="${esc(label)}">
        ${ICONS.download}
      </button>
    `;
  }

  function renderInstantCopyCircle(scope, copyKey) {
    const isCopied = state.copiedKey === copyKey;
    const lbl = isCopied ? t("copied") : t("copyPlainRoster");
    return `
      <button type="button" class="glass-circle ${isCopied ? "copied" : ""}" data-action="instant-copy-roster" data-scope="${esc(scope)}" data-copy-key="${esc(copyKey)}" aria-label="${esc(lbl)}" title="${esc(lbl)}">
        ${isCopied ? ICONS.check : ICONS.copy}
      </button>
    `;
  }

  function renderAccountPopover() {
    const active = getCurrentPersonaObj();
    const activeKind = (active.id === "teacher" || active.id === "host") ? "teacher" : "student";
    const langPref = I18N ? I18N.getLangPref() : "auto";
    const langChoices = [
      { id: "auto", label: t("langAuto") },
      { id: "en", label: "EN" },
      { id: "zh-HK", label: "繁中" }
    ];
    const clockChoices = [
      { id: "before", label: t("demoTimePre") },
      { id: "roll-call", label: t("demoTimeT15") },
      { id: "escalation", label: t("demoTimeT10") },
      { id: "after", label: t("demoTimePost") }
    ];
    return `
      <div id="account-menu" class="float-popover" popover data-anchor-align="end">
        <div class="account-popover-card">
          ${renderAvatar(activeKind, active.code, "md")}
          <div class="account-meta">
            <div class="account-name">${esc(active.name)}</div>
            <div class="account-sub">${esc(active.code)}</div>
          </div>
        </div>
        <button type="button" class="menu-item" data-action="open-notifications-sheet">
          <span class="menu-item-lead">
            ${ICONS.bell}
            <span>${esc(t("notifications"))}</span>
          </span>
          <span class="notif-status-dot ${state.pushEnabled ? "is-on" : ""}" aria-hidden="true"></span>
        </button>
        <button type="button" class="menu-item" data-action="open-help">
          <span class="menu-item-lead">
            ${ICONS.help}
            <span>${esc(t("help"))}</span>
          </span>
          ${ICONS.chevronRight}
        </button>
        ${canManageEvents() ? `
          <button type="button" class="menu-item" data-action="open-applications-sheet">
            <span class="menu-item-lead">
              ${ICONS.link}
              <span>${esc(t("requestLinkTitle"))}</span>
            </span>
            ${ICONS.chevronRight}
          </button>
        ` : ""}
        <div class="demo-clock-block">
          <div class="demo-clock-head">
            ${ICONS.globe}
            <span>${esc(t("language"))}</span>
          </div>
          <div class="segmented demo-clock-seg" role="radiogroup" aria-label="${esc(t("language"))}">
            ${langChoices.map((c) => `
              <button type="button" role="radio" aria-checked="${langPref === c.id}" class="seg-item ${langPref === c.id ? "active" : ""}" data-action="set-lang-pref" data-lang="${c.id}">
                ${esc(c.label)}
              </button>
            `).join("")}
          </div>
        </div>
        <div class="demo-clock-block">
          <div class="demo-clock-head">
            ${ICONS.clock}
            <span>${esc(t("demoTime"))}</span>
          </div>
          <div class="segmented demo-clock-seg" role="radiogroup" aria-label="${esc(t("demoTime"))}">
            ${clockChoices.map((c) => `
              <button type="button" role="radio" aria-checked="${state.clockPreset === c.id}" class="seg-item ${state.clockPreset === c.id ? "active" : ""}" data-action="set-demo-clock" data-preset="${c.id}">
                ${esc(c.label)}
              </button>
            `).join("")}
          </div>
        </div>
        <div class="menu-section-label">${esc(t("demoAccount"))}</div>
        ${PERSONA_CHOICES.map((opt) => {
          const isCurrent = opt.id === active.id && opt.coLeadId === active.coLeadId;
          const optKind = opt.id === "teacher" ? "teacher" : "student";
          const optLabel = optKind === "teacher" ? displayTeacherName(opt.code) : opt.name;
          return `
            <button type="button" class="menu-item ${isCurrent ? "active" : ""}" data-action="switch-persona" data-persona="${opt.id}" data-colead="${opt.coLeadId}">
              <span class="menu-item-lead">
                ${renderAvatar(optKind, opt.code, "sm")}
                <span>
                  <div>${esc(optLabel)}</div>
                  <div class="menu-item-sub">${esc(opt.code)}</div>
                </span>
              </span>
              ${isCurrent ? ICONS.check : ""}
            </button>
          `;
        }).join("")}
        <div class="menu-section-label">${esc(t("demoFlowsHeading"))}</div>
        ${[
          { id: "first-apply", label: t("demoFlowFirstApply"), icon: ICONS.send },
          { id: "returning-smk", label: t("demoFlowReturningSmk"), icon: ICONS.plus },
          { id: "ca-gatekeeper", label: t("demoFlowCaGatekeeper"), icon: ICONS.link },
          { id: "chair-pending", label: t("demoFlowChairPending"), icon: ICONS.check }
        ].map((f) => `
          <button type="button" class="menu-item" data-action="demo-v28-flow" data-flow="${f.id}">
            <span class="menu-item-lead">${f.icon}<span>${esc(f.label)}</span></span>
            ${ICONS.chevronRight}
          </button>
        `).join("")}
      </div>
    `;
  }

  function renderCreateMenuPopover() {
    return "";
  }

  function renderDupTemplatePopover() {
    if (!state.eventEditor || !state.eventEditor.isNew || !V28) return "";
    const templates = V28.getRecurringTemplates(state.events);
    return `
      <div id="dup-template-popover" class="float-popover" popover data-anchor-align="start">
        <div class="popover-section-label">${esc(t("duplicateLastBtn"))}</div>
        ${templates.length ? templates.map((ev) => `
          <button type="button" class="menu-item" data-action="ed-duplicate-template" data-template-id="${esc(ev.id)}">
            <span class="menu-item-lead">
              ${ICONS.history}
              <span>
                <div>${esc(cleanEventTitle(ev))}</div>
                <div class="menu-item-sub">${esc(ev.venue || "下禮堂")} · ${esc(ev.assembly || "07:45")}</div>
              </span>
            </span>
          </button>
        `).join("") : `<div class="row-sub" style="padding:8px 12px;">${esc(t("duplicateLastEmpty"))}</div>`}
      </div>
    `;
  }

  function renderPageMenuPopover(items) {
    if (!items.length) return "";
    return `
      <div id="page-menu" class="float-popover" popover data-anchor-align="end">
        ${items.map((item) => `
          <button type="button" class="menu-item ${item.danger ? "danger" : ""}" data-action="${item.action}" ${item.attrs || ""}>
            <span class="menu-item-lead">${item.icon}<span>${esc(item.label)}</span></span>
            ${item.chevron ? ICONS.chevronRight : ""}
          </button>
        `).join("")}
      </div>
    `;
  }

  // ===== STANDARDISED 3-SLOT TOP BAR (BAND 1) =====

  function renderPageBar({ leftHtml = "", centerTitle = "", rightHtml = "", isEdit = false }) {
    return `
      <header class="page-bar ${isEdit ? "edit-bar" : ""}">
        <div class="page-bar-left">${leftHtml}</div>
        <div class="page-bar-center">
          ${centerTitle ? `<span class="page-bar-title">${esc(centerTitle)}</span>` : ""}
        </div>
        <div class="page-bar-right">${rightHtml}</div>
      </header>
    `;
  }

  function renderBackCircle(action, extraAttrs = "", mobileOnly = false) {
    return `
      <button type="button" class="glass-circle ${mobileOnly ? "mobile-only" : ""}" data-action="${action}" ${extraAttrs} aria-label="${esc(t("back"))}">
        ${ICONS.back}
      </button>
    `;
  }

  function renderCancelAction(action = "cancel-edit") {
    return `<button type="button" class="bar-cancel" data-action="${action}">${esc(t("cancel"))}</button>`;
  }

  // ===== EVENTS LIST BODY (DESKTOP MASTER PANE & MOBILE ROOT) =====

  function renderEventsListBody(inDesktopMaster) {
    const q = state.homeSearch.trim().toLowerCase();
    const matchingEvents = state.events.filter((ev) => {
      if (!q) return true;
      const teacherText = eventTeachersList(ev).map((c) => {
        const tch = getTeacher(c);
        return tch ? `${tch.code} ${tch.name}` : c;
      }).join(" ");
      return `${ev.name} ${ev.date} ${getEventShortDate(ev)} ${ev.venue} ${ev.lead} ${teacherText}`.toLowerCase().includes(q);
    });

    const upcomingEvents = (q ? matchingEvents : matchingEvents.filter((ev) => !ev.isPast))
      .slice()
      .sort((a, b) => String(a.dateIso || "").localeCompare(String(b.dateIso || "")));
    const pastEvents = q ? [] : matchingEvents.filter((ev) => ev.isPast);

    const renderEventRow = (ev) => {
      const active = inDesktopMaster && state.selectedEventId === ev.id && state.screen !== "members" && state.screen !== "event-editor" && state.screen !== "card" && state.screen !== "help" && state.screen !== "intake" && state.screen !== "pending-review";
      return `
        <button type="button" class="nav-row ${active ? "active" : ""}" data-action="open-event" data-event="${esc(ev.id)}">
          <span class="nav-row-lead">
            <span class="nav-date">${esc(getEventShortDate(ev))}</span>
            <span class="nav-title">${esc(cleanEventTitle(ev))}</span>
          </span>
          <span class="nav-trailing">
            ${(!ev.briefApproved && !isMember()) ? `<span class="pending-dot" aria-label="${esc(t("briefPending"))}"></span>` : ""}
            ${ICONS.chevronRight}
          </span>
        </button>
      `;
    };

    const matchingStudents = q && canViewMembers()
      ? state.members.filter((m) => `${m.id} ${m.cls} ${m.no} ${m.name} ${m.team} ${m.role}`.toLowerCase().includes(q)).slice(0, 6)
      : [];

    const matchingTeachers = q && canViewMembers()
      ? state.teachers.filter((tch) => `${tch.code} ${tch.name} ${tch.englishName} ${tch.department}`.toLowerCase().includes(q)).slice(0, 4)
      : [];

    const memberNextEv = isMember() ? state.events.find((e) => e.id === "ev-math-1205") : null;
    const memberNextDebrief = memberNextEv ? getEventDebriefAccess(memberNextEv) : null;
    const memberNextBlock = isMember() && !q && memberNextEv ? `
      <section class="section-block">
        <div class="section-eyebrow">${esc(t("myNextDuty"))}</div>
        <button type="button" class="next-duty-card ${inDesktopMaster && state.screen === "card" ? "active" : ""}" data-action="open-member-card" data-event="ev-math-1205">
          <span class="row-stack" style="flex:1;min-inline-size:0;gap:3px;">
            <span class="next-duty-meta">${esc(getEventShortDate(memberNextEv))} · 08:00–09:30</span>
            <span class="next-duty-title">${esc(cleanEventTitle(memberNextEv))}</span>
            <span class="next-duty-sub">${esc(displayVenue(memberNextEv.venue, memberNextEv))}</span>
          </span>
          <span class="nav-trailing">${ICONS.chevronRight}</span>
        </button>
        ${(memberNextDebrief && memberNextDebrief.visible) ? `
          <div class="editorial-list" style="margin-block-start:4px;">
            <button type="button" class="nav-row" data-action="open-event-debrief" data-event="ev-math-1205">
              <span class="nav-row-icon-lead">${ICONS.check}<span class="nav-title">${esc(t("debrief"))} · 小學數學挑戰賽</span></span>
              <span class="nav-trailing">${ICONS.chevronRight}</span>
            </button>
          </div>
        ` : ""}
      </section>
    ` : "";

    const recentlyDeletedBlock = (canManageEvents() && !q && state.deletedEvents.length) ? `
      <section class="section-block deleted-section">
        <button type="button" class="deleted-toggle-btn" data-action="toggle-recently-deleted" aria-expanded="${Boolean(state.showDeleted)}">
          <span class="deleted-toggle-lead">
            ${ICONS.trash}
            <span>${esc(t("recentlyDeleted"))}${showCount(state.deletedEvents.length) ? ` (${state.deletedEvents.length})` : ""}</span>
          </span>
          ${state.showDeleted ? ICONS.chevronDown : ICONS.chevronRight}
        </button>
        ${state.showDeleted ? `
          <div class="field-stack" style="gap:6px;">
            ${state.deletedEvents.map((item) => `
              <div class="deleted-row">
                <div class="row-stack" style="min-inline-size:0;flex:1;">
                  <span class="row-name" style="font-size:14px;">${esc(cleanEventTitle(item.event))}</span>
                  <span class="row-sub">${esc(getEventShortDate(item.event))}</span>
                </div>
                <button type="button" class="restore-pill-btn" data-action="confirm-restore-deleted" data-deleted-id="${esc(item.event.id)}">
                  ${esc(t("restore"))}
                </button>
              </div>
            `).join("")}
          </div>
        ` : ""}
      </section>
    ` : "";

    const pendingTrayBlock = (!q && V28) ? V28.renderPendingTray({
      state,
      t,
      ICONS,
      showCount,
      canManageEvents: canManageEvents(),
      isHostTeacher: isHostTeacher(),
      inDesktopMaster,
      formatDateRangeMeta
    }) : "";

    return `
      ${pendingTrayBlock}
      ${memberNextBlock}

      <section class="section-block">
        <div class="section-eyebrow">${esc(q ? t("events") : t("upcoming"))}</div>
        <div class="editorial-list">
          ${upcomingEvents.length ? upcomingEvents.map(renderEventRow).join("") : `<div class="row-sub">${esc(t("noMatchingEvents"))}</div>`}
        </div>
      </section>

      ${pastEvents.length ? `
        <section class="section-block">
          <div class="section-eyebrow">${esc(t("past"))}</div>
          <div class="editorial-list">
            ${pastEvents.map(renderEventRow).join("")}
          </div>
        </section>
      ` : ""}

      ${(matchingTeachers.length || matchingStudents.length) ? `
        <section class="section-block">
          <div class="section-eyebrow">${esc(t("people"))}</div>
          <div class="editorial-list">
            ${matchingTeachers.map((tch) => `
              <button type="button" class="nav-row" data-action="inspect-person" data-person-kind="teacher" data-person-id="${esc(tch.code)}">
                <span class="nav-row-lead">
                  ${renderAvatar("teacher", tch.code, "sm")}
                  <span class="nav-title">${esc(displayTeacherName(tch))}</span>
                </span>
                <span class="nav-trailing">${ICONS.chevronRight}</span>
              </button>
            `).join("")}
            ${matchingStudents.map((m) => `
              <button type="button" class="nav-row" data-action="inspect-person" data-person-kind="student" data-person-id="${esc(m.id)}">
                <span class="nav-row-lead">
                  ${renderAvatar("student", m.id, "sm")}
                  <span class="nav-title">${esc(m.name)}</span>
                </span>
                <span class="nav-trailing">${ICONS.chevronRight}</span>
              </button>
            `).join("")}
          </div>
        </section>
      ` : ""}

      ${recentlyDeletedBlock}
    `;
  }

  function renderDockSearchPair(inputId) {
    const showCreateDirect = canManageEvents() && state.screen !== "event-editor";
    const showHostRequest = isHostTeacher() && state.screen !== "intake";
    return `
      <div class="dock-search-row">
        <label class="glass-search">
          ${ICONS.search}
          <input id="${inputId}" type="search" value="${esc(state.homeSearch)}" placeholder="${esc(t("search"))}">
        </label>
        ${showCreateDirect ? `
          <button type="button" class="dock-create-btn" data-action="open-new-event" aria-label="${esc(t("newEvent"))}" title="${esc(t("newEvent"))}">
            ${ICONS.plus}
          </button>
        ` : (showHostRequest ? `
          <button type="button" class="dock-create-btn" data-action="open-intake" aria-label="${esc(t("requestSupportBtn"))}" title="${esc(t("requestSupportBtn"))}">
            ${ICONS.plus}
          </button>
        ` : "")}
      </div>
    `;
  }

  function renderDesktopMaster() {
    return `
      <aside class="master-pane" aria-label="${esc(t("eventsList"))}">
        <div class="scroll-edge-top" aria-hidden="true"></div>
        <header class="master-bar">
          <h1 class="page-title">${esc(t("events"))}</h1>
          <div class="master-bar-actions">
            ${renderWorkspaceRootActions("desktop")}
          </div>
        </header>
        <div class="master-scroll">
          ${renderEventsListBody(true)}
        </div>
        <div class="master-dock">
          ${renderDockSearchPair("home-search-desktop")}
        </div>
      </aside>
    `;
  }

  // ===== SCREEN 1: MOBILE EVENTS HOME =====

  function renderHomeScreen() {
    return `
      <header class="page-bar root-bar">
        <h1 class="page-title">${esc(t("events"))}</h1>
        <div class="page-bar-right">
          ${renderWorkspaceRootActions("mobile")}
        </div>
      </header>

      <div class="page-scroll">
        <div class="page-inner">
          ${renderEventsListBody(false)}
        </div>
      </div>

      <div class="bottom-dock">
        <div class="bottom-dock-inner search-dock">
          ${renderDockSearchPair("home-search-mobile")}
        </div>
      </div>
    `;
  }

  // ===== SCREEN 2: EVENT OVERVIEW (v2.6 #2 3-COL META ALIGNMENT, #5/#6 [HANDOVER?][DOWNLOAD][EDIT], #9 DIRECT EXTERNAL LINKS) =====

  function renderEventScreen(ev) {
    if (!ev) {
      return `
        ${renderPageBar({ leftHtml: renderBackCircle("go-screen", `data-screen="home"`, true) })}
        <div class="page-scroll">
          <div class="page-inner">
            <h1 class="page-title">${esc(t("noEvents"))}</h1>
            <p class="row-sub">${esc(t("noEventsHint"))}</p>
          </div>
        </div>
      `;
    }

    const totalOnDuty = ev.dutyTeams
      ? ev.dutyTeams.reduce((a, tm) => a + tm.members.filter((m) => m.onDuty).length, 0)
      : 0;

    const awardeeCountMeta = ev.awardRounds ? (() => {
      let arrived = 0;
      let total = 0;
      ev.awardRounds.forEach((r) => r.awardees.forEach((a) => {
        if (a.status !== "deferred") {
          total += 1;
          if (a.status === "arrived") arrived += 1;
        }
      }));
      return { arrived, total, label: showCount(total) ? `${arrived}/${total}` : "" };
    })() : { arrived: 0, total: 0, label: "" };

    const guestTotal = ev.guests ? ev.guests.length : 0;
    const guestStats = (ev.guests && showCount(guestTotal)) ? `${ev.guests.filter((g) => g.arrived).length}/${guestTotal}` : "";
    const praiseCount = state.praises.filter((p) => p.eventId === ev.id).length;
    const teachers = eventTeachersList(ev);
    const isMultiDay = Boolean(ev.dayShifts && ev.dayShifts.length);
    const activeLeadId = getActiveEventLeadId(ev);
    const displayLeadIds = (() => {
      const ids = getEventLeadIds(ev);
      if (activeLeadId && !ids.includes(activeLeadId)) return [activeLeadId, ...ids];
      return ids;
    })();
    const debriefAccess = getEventDebriefAccess(ev);
    const bEv = getBackendEvent(ev.id);
    const briefNeedsConfirm = !isMember() && (!ev.briefApproved || Boolean(bEv && !bEv.briefApproved));
    const trailingChevron = `<span class="nav-trailing-glyph" aria-hidden="true">${ICONS.chevronRight}</span>`;
    const trailingExternal = `<span class="nav-trailing-glyph" aria-hidden="true">${ICONS.externalLink}</span>`;

    const teamOrShiftCluster = ev.track === "Standard" ? `
      <div class="team-summary-list ${(ev.dutyTeams && ev.dutyTeams.length >= 2) ? "is-multi" : ""}">
        ${(ev.dutyTeams && ev.dutyTeams.length) ? ev.dutyTeams.map((team) => {
          const teamLabel = displayTeamName(team.teamName, team.teamId);
          const visible = getScopedTeamEntries(ev, team);
          return `
            <div class="team-summary">
              <button type="button" class="team-summary-head" data-action="inspect-group" data-team="${esc(teamLabel)}">
                ${teamIconFor(teamLabel)}
                <span>${esc(formatTeamLabel(teamLabel))}</span>
                ${ICONS.chevronRight.replace('class="icon"', 'class="icon team-head-chevron"')}
              </button>
              <div class="team-summary-chips">
                ${visible.length
                  ? visible.map((entry) => renderPersonChip("student", entry.id, { eventId: ev.id })).join("")
                  : `<span class="row-sub">${esc(t("noStudentsAssigned"))}</span>`
                }
              </div>
            </div>
          `;
        }).join("") : `<div class="row-sub">${esc(t("noDutyTeamsYet"))}</div>`}
      </div>
    ` : `
      <div class="editorial-list">
        ${ev.poolShifts ? ev.poolShifts.map((s) => `
          <button type="button" class="nav-row" data-action="go-screen" data-screen="shifts">
            <span class="nav-row-icon-lead">
              ${ICONS.hand}
              <span class="nav-title">${esc(s.title)}</span>
            </span>
            <span class="nav-trailing">${showCount(s.target) ? `<span>${s.claimedIds.length}/${s.target}</span>` : ""}${trailingChevron}</span>
          </button>
        `).join("") : (ev.dayShifts || []).map((d) => {
          const meta = getDatedSessionMeta(ev, d);
          return `
            <button type="button" class="nav-row" data-action="open-infoday-shift" data-shift="${esc(d.id)}">
              <span class="nav-row-icon-lead">
                ${ICONS.hand}
                <span class="nav-title">${esc(meta.full)}</span>
              </span>
              <span class="nav-trailing">${showCount(d.zones.length) ? `<span>${esc(t("zonesCount", { n: d.zones.length }))}</span>` : ""}${trailingChevron}</span>
            </button>
          `;
        }).join("")}
      </div>
    `;

    const debriefRowHtml = debriefAccess.visible ? `
      <button type="button" class="nav-row" data-action="open-debrief">
        <span class="nav-row-icon-lead">${ICONS.check}<span class="nav-title">${esc(t("debrief"))}</span></span>
        <span class="nav-trailing">${showCount(praiseCount) ? `<span>${praiseCount}</span>` : ""}${trailingChevron}</span>
      </button>
    ` : "";

    const noticesRowHtml = canSeeNotices() ? `
      <button type="button" class="nav-row" data-action="go-screen" data-screen="notices">
        <span class="nav-row-icon-lead">${ICONS.notice}<span class="nav-title">${esc(t("notices"))}</span></span>
        <span class="nav-trailing">${trailingChevron}</span>
      </button>
    ` : "";

    const mods = getEventEnabledModules(ev);
    const formatMatSize = (b) => {
      const n = Number(b) || 0;
      if (!n) return "";
      if (n < 1024) return `${n} B`;
      if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
      return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    };
    // Direct Uploaded Files & External Material Links (#A8 & Item #11)
    const materialsRowsHtml = (ev.materials || []).filter((m) => m.title || m.url || m.fileName).map((mat) => {
      if (mat.kind === "file") {
        const href = mat.url || "#";
        const sizeLabel = formatMatSize(mat.fileSize);
        return `
          <a class="nav-row material-link-row" href="${esc(href)}" download="${esc(mat.fileName || mat.title || "file")}">
            <span class="nav-row-icon-lead">${ICONS.doc}<span class="nav-title">${esc(displayMaterialTitle(mat))}</span></span>
            <span class="nav-trailing">${sizeLabel ? `<span>${esc(sizeLabel)}</span>` : ""}<span class="nav-trailing-glyph" aria-hidden="true">${ICONS.download}</span></span>
          </a>
        `;
      }
      return `
        <a class="nav-row material-link-row" href="${esc(normalizeExternalUrl(mat.url))}" target="_blank" rel="noopener noreferrer">
          <span class="nav-row-icon-lead">${ICONS.link}<span class="nav-title">${esc(displayMaterialTitle(mat))}</span></span>
          <span class="nav-trailing">${trailingExternal}</span>
        </a>
      `;
    }).join("");

    const moduleRowsHtml = [
      mods.script ? `
        <button type="button" class="nav-row" data-action="go-screen" data-screen="script">
          <span class="nav-row-icon-lead">${ICONS.list}<span class="nav-title">${esc(t("script"))}</span></span>
          <span class="nav-trailing">${trailingChevron}</span>
        </button>
      ` : "",
      mods.awardees ? `
        <button type="button" class="nav-row" data-action="go-screen" data-screen="awardees">
          <span class="nav-row-icon-lead">${ICONS.star}<span class="nav-title">${esc(t("awardeeList"))}</span></span>
          <span class="nav-trailing">${awardeeCountMeta.label ? `<span>${esc(awardeeCountMeta.label)}</span>` : ""}${trailingChevron}</span>
        </button>
      ` : "",
      mods.guests ? `
        <button type="button" class="nav-row" data-action="go-screen" data-screen="guests">
          <span class="nav-row-icon-lead">${ICONS.card}<span class="nav-title">${esc(t("guestList"))}</span></span>
          <span class="nav-trailing">${guestStats ? `<span>${esc(guestStats)}</span>` : ""}${trailingChevron}</span>
        </button>
      ` : "",
      materialsRowsHtml
    ].filter(Boolean).join("");

    const activityLogRowHtml = canManageEvents() ? `
      <button type="button" class="nav-row" data-action="open-activity-log" data-event="${esc(ev.id)}">
        <span class="nav-row-icon-lead">${ICONS.history}<span class="nav-title">${esc(t("activityLog"))}</span></span>
        <span class="nav-trailing">${trailingChevron}</span>
      </button>
    ` : "";

    const coordinationRowsHtml = [
      noticesRowHtml,
      `
        <button type="button" class="nav-row" data-action="go-screen" data-screen="brief">
          <span class="nav-row-icon-lead">${ICONS.doc}<span class="nav-title">${esc(t("brief"))}</span></span>
          <span class="nav-trailing">${briefNeedsConfirm ? `<span class="pending-dot" aria-label="${esc(t("briefPending"))}"></span>` : ""}${trailingChevron}</span>
        </button>
      `,
      ev.track === "Standard" ? `
        <button type="button" class="nav-row" data-action="go-screen" data-screen="duty">
          <span class="nav-row-icon-lead">${ICONS.people}<span class="nav-title">${esc(t("dutyRoster"))}</span></span>
          <span class="nav-trailing">${showCount(totalOnDuty) ? `<span>${totalOnDuty}</span>` : ""}${trailingChevron}</span>
        </button>
      ` : (!isMultiDay ? `
        <button type="button" class="nav-row" data-action="go-screen" data-screen="shifts">
          <span class="nav-row-icon-lead">${ICONS.people}<span class="nav-title">${esc(t("shiftsZones"))}</span></span>
          <span class="nav-trailing">${trailingChevron}</span>
        </button>
      ` : "")
    ].filter(Boolean).join("");

    const recordsRowsHtml = [debriefRowHtml, activityLogRowHtml].filter(Boolean).join("");

    const docGroupsHtml = `
      <div class="event-doc-groups">
        <section class="event-doc-group" aria-label="${esc(t("evGroupCoordination"))}">
          <div class="section-eyebrow">${esc(t("evGroupCoordination"))}</div>
          <div class="editorial-list">${coordinationRowsHtml}</div>
        </section>
        ${moduleRowsHtml ? `
          <section class="event-doc-group" aria-label="${esc(t("evGroupMaterials"))}">
            <div class="section-eyebrow">${esc(t("evGroupMaterials"))}</div>
            <div class="editorial-list">${moduleRowsHtml}</div>
          </section>
        ` : ""}
        ${recordsRowsHtml ? `
          <section class="event-doc-group" aria-label="${esc(t("evGroupRecords"))}">
            <div class="section-eyebrow">${esc(t("evGroupRecords"))}</div>
            <div class="editorial-list">${recordsRowsHtml}</div>
          </section>
        ` : ""}
      </div>
    `;

    const actorId = getCurrentActorId();
    const handoverState = bEv ? bEv.handoverState : "NONE";
    let handoverBtnHtml = "";
    if (!isMember()) {
      if (handoverState === "DELEGATED" && (actorId === activeLeadId || isEventLeadOn(ev, actorId))) {
        handoverBtnHtml = `<button type="button" class="glass-circle" data-action="return-handover" data-event="${esc(ev.id)}" aria-label="${esc(t("returnHandover"))}" title="${esc(t("returnHandover"))}">${ICONS.swap}</button>`;
      } else if (isEventLeadOn(ev, actorId)) {
        handoverBtnHtml = `<button type="button" class="glass-circle" data-action="open-handover-sheet" data-event="${esc(ev.id)}" aria-label="${esc(t("handover"))}" title="${esc(t("handover"))}">${ICONS.swap}</button>`;
      } else if (isTeacher() && handoverState === "PENDING_ACCEPTANCE") {
        handoverBtnHtml = `<button type="button" class="glass-circle" data-action="open-handover-sheet" data-event="${esc(ev.id)}" aria-label="${esc(t("takeOver"))}" title="${esc(t("takeOver"))}">${ICONS.swap}</button>`;
      }
    }

    // Strict Canonical Order: [Handover?] · [Copy Arrival Notice] · [Download Event] · [Edit] (Edit ALWAYS rightmost!)
    const arrivalNoticeBtn = !isMember() ? `
      <button type="button" class="glass-circle" data-action="copy-arrival-notice" data-event="${esc(ev.id)}" aria-label="${esc(t("copyArrivalNotice"))}" title="${esc(t("copyArrivalNotice"))}">
        ${ICONS.copy}
      </button>
    ` : "";

    const downloadEventBtn = !isMember() ? `
      <button type="button" class="glass-circle" data-action="download-event-zip" data-event="${esc(ev.id)}" aria-label="${esc(t("downloadEvent"))}" title="${esc(t("downloadEvent"))}">
        ${ICONS.download}
      </button>
    ` : "";

    const rightHtml = `
      ${handoverBtnHtml}
      ${arrivalNoticeBtn}
      ${downloadEventBtn}
      ${canManageEvents() ? renderEditPill("open-edit-event", t("edit")) : ""}
    `;

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="home"`, true),
        centerTitle: cleanEventTitle(ev),
        rightHtml
      })}

      <div class="page-scroll">
        <div class="page-inner event-overview-inner">
          <h1 class="page-title">${esc(eventDetailHeading(ev))}</h1>

          <div class="overview-meta-grid">
            <div class="meta-row">${ICONS.clock}<span class="overview-meta-text">${esc(ev.assembly)}</span></div>
            <div class="meta-row" data-meta-group="teachers" aria-label="${esc(t("teachers"))}">
              ${ICONS.people}
              <div class="overview-chips-cell">
                ${teachers.map((code) => renderPersonChip("teacher", code, { eventId: ev.id })).join("")}
              </div>
            </div>

            <div class="meta-row">${ICONS.pin}<span class="overview-meta-text">${esc(displayVenue(ev.venue, ev))}</span></div>
            <div class="meta-row" data-meta-group="lead" aria-label="${esc(t("eventLead"))}">
              ${displayLeadIds.length ? ICONS.flag : ""}
              <div class="overview-chips-cell">
                ${displayLeadIds.map((lid) => renderPersonChip("student", lid, { eventId: ev.id })).join("")}
              </div>
            </div>
          </div>

          ${teamOrShiftCluster}

          ${docGroupsHtml}
        </div>
      </div>
    `;
  }

  // ===== SCREEN 3A: COHESIVE EDITORIAL BRIEF (CANCEL | EDIT BRIEF | DONE) =====

  function renderBriefScreen(ev) {
    const isEditing = state.editMode === "brief" && state.draft;
    const reminder = !isMember() ? getLatestReminder(ev.category) : null;

    if (isEditing) {
      return `
        ${renderPageBar({
          leftHtml: renderCancelAction("cancel-edit"),
          centerTitle: t("editBrief"),
          rightHtml: renderDoneButton("save-brief", t("done")),
          isEdit: true
        })}

        <div class="page-scroll">
          <div class="page-inner edit-inner">
            <div class="edit-context-caption">${esc(eventDetailHeading(ev))}</div>

            <div class="field-stack">
              <div class="icon-input-wrap">
                ${ICONS.clock}
                <input class="field-input" type="text" value="${esc(state.draft.timeVenue)}" data-draft-brief-flat="timeVenue" placeholder="${esc(t("whenWhere"))}" aria-label="${esc(t("whenWhere"))}">
              </div>
              <div class="icon-input-wrap">
                ${ICONS.people}
                <textarea class="field-textarea is-compact-auto" rows="2" data-draft-brief-flat="scale" placeholder="${esc(t("scale"))}" aria-label="${esc(t("scale"))}">${esc(state.draft.scale)}</textarea>
              </div>
              <div class="icon-input-wrap">
                ${ICONS.star}
                <input class="field-input" type="text" value="${esc(state.draft.guest)}" data-draft-brief-flat="guest" placeholder="${esc(t("guestOfHonour"))}" aria-label="${esc(t("guestOfHonour"))}">
              </div>
              <div class="icon-input-wrap">
                ${ICONS.flag}
                <input class="field-input" type="text" value="${esc(state.draft.contact)}" data-draft-brief-flat="contact" placeholder="${esc(t("dayOfContact"))}" aria-label="${esc(t("dayOfContact"))}">
              </div>
              <textarea class="field-textarea tall" data-draft-brief-flat="operations" placeholder="${esc(t("operationsNotes"))}" aria-label="${esc(t("operationsNotes"))}">${esc(state.draft.operations)}</textarea>
            </div>
          </div>
        </div>
      `;
    }

    const paragraphs = composeBriefOperations(ev.brief)
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const bEv = getBackendEvent(ev.id);
    const needsReconfirm = Boolean(bEv && !bEv.briefApproved && (bEv.briefVersion || 1) > 1);

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="event"`),
        centerTitle: t("brief"),
        rightHtml: canManageEvents() ? renderEditPill("start-edit-brief", t("edit")) : ""
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("brief"))}</h1>
            <div class="page-subtitle" style="display:inline-flex;align-items:center;gap:6px;">
              <span>${esc(eventDetailHeading(ev))}${ev.briefApproved ? ` · ${t("confirmedTag")}` : ""}</span>
              ${needsReconfirm ? `<span class="pending-dot" aria-label="${esc(t("briefPending"))}"></span>` : ""}
            </div>
          </div>

          ${needsReconfirm ? `<div class="whisper-cue">${esc(t("briefReconfirmCue"))}</div>` : ""}

          <dl class="brief-facts">
            <dt class="brief-fact-label">${esc(t("whenWhere"))}</dt>
            <dd class="brief-fact-value">${esc((ev.brief && ev.brief.timeVenue) || "—")}</dd>
            <dt class="brief-fact-label">${esc(t("scale"))}</dt>
            <dd class="brief-fact-value">${esc((ev.brief && ev.brief.scale) || "—")}</dd>
            <dt class="brief-fact-label">${esc(t("guest"))}</dt>
            <dd class="brief-fact-value">${esc(ev.guest || "—")}</dd>
            <dt class="brief-fact-label">${esc(t("contact"))}</dt>
            <dd class="brief-fact-value">${renderBriefContactValue(ev)}</dd>
          </dl>

          ${paragraphs.length ? `
            <div class="brief-prose">
              ${paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
            </div>
          ` : ""}

          ${(() => {
            if (!reminder || isMember() || ev.isPast) return "";
            const lessonKey = `${ev.id}:${reminder.id}`;
            if (state.dismissedLessons[lessonKey] || state.appliedLessons[lessonKey]) return "";
            const srcLabel = reminder.sourceDate && reminder.sourceEventName
              ? `${reminder.sourceDate} ${reminder.sourceEventName}`
              : (reminder.eventName || "");
            return `
              <div class="past-lesson-callout" data-lesson-id="${esc(reminder.id)}">
                <div class="section-eyebrow">${esc(t("pastLessonFrom", { src: srcLabel }))}</div>
                <div class="past-lesson-text">${esc(reminder.fix)}</div>
                <div class="past-lesson-actions">
                  ${canManageEvents() ? `
                    <button type="button" class="glass-pill" data-action="apply-past-lesson" data-issue-id="${esc(reminder.id)}">
                      ${ICONS.plus}<span>${esc(t("addToBrief"))}</span>
                    </button>
                  ` : ""}
                  <button type="button" class="glass-pill soft" data-action="dismiss-past-lesson" data-issue-id="${esc(reminder.id)}">
                    ${esc(t("dismiss"))}
                  </button>
                </div>
              </div>
            `;
          })()}
        </div>
      </div>

      ${isTeacher() ? `
        <div class="bottom-dock">
          <div class="bottom-dock-inner">
            <button type="button" class="cta-pill ${ev.briefApproved ? "confirmed" : ""}" data-action="toggle-brief-approve">
              ${ICONS.check}
              <span>${esc(ev.briefApproved ? t("briefConfirmed") : t("confirmBrief"))}</span>
            </button>
          </div>
        </div>
      ` : ""}
    `;
  }

  // ===== SCREEN 3B: DUTY ROSTER ([COPY] · [EDIT], ZERO BROWN SHIELD ICON #4) =====

  function renderDutyScreen(ev) {
    const isEditing = state.editMode === "duty" && state.draft;
    const coLeadTeamId = isCoLead() ? getCoLeadTeamId() : "";

    if (isEditing) {
      const teamsWithIndex = state.draft.dutyTeams
        .map((team, tIdx) => ({ team, tIdx }))
        .filter(({ team }) => canManageEvents() || (isCoLead() && (team.teamId === coLeadTeamId || (team.teamId === "mc-core" && coLeadTeamId === "mc-a"))));

      const availableTeams = canManageEvents()
        ? TEAMS.filter((tm) => !state.draft.dutyTeams.some((et) => et.teamId === tm.id || displayTeamName(et.teamName, et.teamId) === tm.name))
        : [];

      return `
        ${renderPageBar({
          leftHtml: renderCancelAction("cancel-edit"),
          centerTitle: t("editDutyRoster"),
          rightHtml: renderDoneButton("save-duty", t("done")),
          isEdit: true
        })}

        <div class="page-scroll">
          <div class="page-inner edit-inner">
            <div class="edit-context-caption">${esc(eventDetailHeading(ev))}</div>

            ${teamsWithIndex.length ? teamsWithIndex.map(({ team, tIdx }) => {
              const teamLabel = displayTeamName(team.teamName, team.teamId);
              const onDutyCount = team.members.filter((m) => m.onDuty).length;
              const sortedMembers = team.members
                .map((entry, mIdx) => ({ entry, mIdx }))
                .sort((a, b) => {
                  if (a.entry.onDuty !== b.entry.onDuty) return a.entry.onDuty ? -1 : 1;
                  return compareMembersByRole(getMember(a.entry.id), getMember(b.entry.id), ev.id);
                });
              return `
                <section class="section-block">
                  <div class="section-head centered">
                    <h2 class="section-heading" style="display:inline-flex;align-items:center;gap:9px;">
                      ${teamIconFor(teamLabel)}
                      <span>${esc(teamLabel)}</span>
                      ${showCount(onDutyCount) ? `<span class="section-eyebrow">${onDutyCount}</span>` : ""}
                    </h2>
                    <div class="row-controls" style="gap:10px;">
                      ${(() => {
                        const b = getBackend();
                        if (!b) return "";
                        const func = team.teamId.startsWith("mc") ? "mc" : (team.teamId.startsWith("bs") ? "bs" : "rc");
                        const rec = b.getAutoRotationSuggestion(ev ? ev.id : null, [func])?.[func];
                        const sugIds = new Set([...((rec?.recommendedCoLeads || []).map((x) => x.memberId)), ...((rec?.recommendedMembers || []).map((x) => x.memberId))]);
                        const sameIds = new Set(team.members.map((m) => m.id));
                        const pickIds = Array.from(sugIds).filter((id) => sameIds.has(id)).sort();
                        const curIds = team.members.filter((m) => m.onDuty).map((m) => m.id).sort();
                        const differs = pickIds.length > 0 && pickIds.join(",") !== curIds.join(",");
                        return differs ? `<button type="button" class="text-link" data-action="draft-autofill-team" data-team-idx="${tIdx}">${esc(t("resetRotation"))}</button>` : "";
                      })()}
                      <button type="button" class="text-link" data-action="open-add-roster-member-sheet" data-team-idx="${tIdx}">
                        ${ICONS.plus}<span>${esc(t("add"))}</span>
                      </button>
                    </div>
                  </div>

                  <div class="compact-edit-list">
                    ${sortedMembers.map(({ entry, mIdx }) => {
                      const m = getMember(entry.id);
                      return `
                        <div class="duty-inline-row ${entry.onDuty ? "" : "off"}">
                          <button type="button" class="check-hit" data-action="draft-toggle-duty-check" data-team-idx="${tIdx}" data-member-idx="${mIdx}" aria-pressed="${entry.onDuty}" aria-label="${esc(`${entry.onDuty ? t("remove") : t("add")} ${entry.id}`)}">
                            <span class="check-circle ${entry.onDuty ? "checked" : ""}" aria-hidden="true">${ICONS.check}</span>
                          </button>
                          <div class="duty-inline-main">
                            <div class="row-primary">
                              ${renderAvatar("student", entry.id, "sm", { eventId: ev.id })}
                              <span class="row-name">${esc(m ? m.name : entry.id)}</span>
                            </div>
                            ${entry.onDuty ? `
                              <input class="inline-role-input" type="text" value="${esc(entry.role)}" data-draft-duty-role="${tIdx}:${mIdx}" placeholder="${esc(t("roleLabel"))}" aria-label="${esc(`${t("roleLabel")} ${entry.id}`)}">
                            ` : ""}
                          </div>
                        </div>
                      `;
                    }).join("")}
                  </div>
                </section>
              `;
            }).join("") : `<div class="row-sub">${esc(t("teamNotScheduled"))}</div>`}

            ${availableTeams.length ? `
              <div class="inline-actions-row">
                <button type="button" class="glass-pill soft" data-action="open-add-team-sheet">
                  ${ICONS.plus}<span>${esc(t("addTeam"))}</span>
                </button>
              </div>
            ` : ""}
          </div>
        </div>
      `;
    }

    const teamsSource = ev.dutyTeams || [];
    const rightHtml = canEditRoster() ? `
      ${renderInstantCopyCircle(ev.id, "duty")}
      ${renderEditPill("start-edit-duty", t("edit"))}
    ` : "";
    const backend = getBackend();
    const scopedSlots = backend ? backend.getScopedRoster(ev.id, getCurrentActorId()) : [];
    const slotByMember = new Map((scopedSlots || []).map((s) => [s.memberId, s]));

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="event"`),
        centerTitle: t("dutyRoster"),
        rightHtml
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("dutyRoster"))}</h1>
            <div class="page-subtitle">${esc(eventDetailHeading(ev))}</div>
          </div>

          ${teamsSource.length ? teamsSource.map((team, tIdx) => {
            const teamLabel = displayTeamName(team.teamName, team.teamId);
            const visible = getScopedTeamEntries(ev, team);
            const fallbackCanEdit = canOperateTeamAttendance(team);
            return `
              <section class="section-block">
                <div class="section-head centered">
                  <button type="button" class="team-heading-btn" data-action="inspect-group" data-team="${esc(teamLabel)}">
                    ${teamIconFor(teamLabel)}
                    <span>${esc(teamLabel)}</span>
                    ${ICONS.chevronRight.replace('class="icon"', 'class="icon team-head-chevron"')}
                  </button>
                  ${showCount(visible.length) ? `<span class="section-eyebrow">${visible.length}</span>` : ""}
                </div>
                <div>
                  ${visible.length ? visible.map((entry) => {
                    const m = getMember(entry.id);
                    const cleanRole = displayDutyRole(entry.role);
                    const bSlot = slotByMember.get(entry.id);
                    const canMarkRow = bSlot ? Boolean(bSlot.canMark) : fallbackCanEdit;
                    const displayStatus = (bSlot && bSlot.status && bSlot.status !== "UNMARKED")
                      ? mapEngineStatusToUi(bSlot.status)
                      : entry.status;
                    return `
                      <div class="item-row">
                        <div class="row-lead">
                          ${renderPersonChip("student", entry.id, { eventId: ev.id })}
                          <div class="row-stack">
                            <span class="row-name">${esc(m ? m.name : entry.id)}</span>
                            ${cleanRole ? `<span class="row-sub">${esc(cleanRole)}</span>` : ""}
                          </div>
                        </div>
                        <div class="row-controls">
                          ${renderAttendanceStatusControl(
                            displayStatus,
                            `data-att-kind="duty" data-att-team="${tIdx}" data-att-member="${esc(entry.id)}" data-att-current="${esc(displayStatus)}"`,
                            canMarkRow
                          )}
                        </div>
                      </div>
                    `;
                  }).join("") : `<div class="row-sub">${esc(t("noStudentsOnDuty"))}</div>`}
                </div>
              </section>
            `;
          }).join("") : `<div class="row-sub">${esc(t("noDutyTeamsYet"))}</div>`}
        </div>
      </div>
    `;
  }

  // ===== SCREEN 3C: AWARDEE LIST ([EXPORT .DOCX] · [EDIT]) =====

  function renderAwardeesScreen(ev) {
    const isEditing = state.editMode === "awardees" && state.draft;
    const rounds = isEditing ? state.draft.awardRounds : (ev.awardRounds || []);
    const lookup = getCompiledAwardeeLookup(ev, rounds);

    if (isEditing) {
      return `
        ${renderPageBar({
          leftHtml: renderCancelAction("cancel-edit"),
          centerTitle: t("editAwardees"),
          rightHtml: renderDoneButton("save-awardees", t("done")),
          isEdit: true
        })}

        <div class="page-scroll">
          <div class="page-inner edit-inner">
            <div class="edit-context-caption">${esc(eventDetailHeading(ev))}</div>

            ${rounds.length ? rounds.map((round, rIdx) => `
              <section class="section-block" style="gap:8px;">
                <div class="round-group-head">
                  <button type="button" class="round-title-stack" data-action="open-round-sheet" data-round="${rIdx}" aria-label="${esc(t("editRound"))}">
                    <span class="round-eyebrow">${esc(t("roundN", { n: rIdx + 1 }))}</span>
                    <span class="round-title-line">${esc(stripRoundPrefix(round.title, rIdx))}</span>
                  </button>
                  <button type="button" class="round-add-btn" data-action="open-awardee-sheet" data-round="${rIdx}" data-awardee="-1" aria-label="${esc(t("addAwardee"))}" title="${esc(t("addAwardee"))}">
                    ${ICONS.plus}
                  </button>
                </div>

                ${round.awardees.length ? `
                  <div class="grouped-list">
                    ${round.awardees.map((aw, aIdx) => {
                      const meta = lookup.resolve(aw);
                      const awardTxt = getUniversalAwardText(aw);
                      const showAward = awardTxt && !isAwardRedundantWithRound(awardTxt, round.title, round.awardees);
                      const rareNote = sanitizeRareNote(aw.note);
                      const sub = [showAward ? awardTxt : "", rareNote].filter(Boolean).join(" · ");
                      return `
                        <button type="button" class="grouped-row ${meta.isDeferred ? "dimmed" : ""}" data-action="open-awardee-sheet" data-round="${rIdx}" data-awardee="${aIdx}">
                          <span class="row-stack" style="flex:1;min-inline-size:0;">
                            <span class="aw-row-lead">
                              ${aw.cls ? `<span class="aw-cls-col">${esc(aw.cls)}</span>` : ""}
                              <span class="row-name">${esc(aw.name || t("unnamed"))}</span>
                            </span>
                            ${sub ? `<span class="row-sub" style="padding-inline-start:${aw.cls ? "42px" : "0"};">${esc(sub)}</span>` : ""}
                          </span>
                          <span class="nav-trailing">
                            <span class="aw-symbols">
                              ${meta.isRepeat ? `<span class="repeat-badge" aria-label="${esc(t("repeatAwardee"))}" title="${esc(t("repeatAwardee"))}">${ICONS.layers}<span>×${meta.repeatCount}</span></span>` : ""}
                              ${meta.isHandover ? `<span class="handover-sym" aria-label="${esc(t("handoverRequired"))}" title="${esc(t("handoverRequired"))}">${ICONS.swap}<span>${esc(t("handover"))}</span></span>` : ""}
                              ${meta.isDeferred ? `<span class="deferred-sym" aria-label="${esc(t("deferred"))}" title="${esc(t("deferred"))}">${ICONS.deferred}</span>` : ""}
                            </span>
                            ${ICONS.chevronRight}
                          </span>
                        </button>
                      `;
                    }).join("")}
                  </div>
                ` : `<div class="row-sub">${esc(t("noAwardeesInRound"))}</div>`}
              </section>
            `).join("") : `<div class="row-sub">${esc(t("addRoundOrPaste"))}</div>`}

            <div class="inline-actions-row">
              <button type="button" class="glass-pill soft" data-action="open-round-sheet" data-round="-1">
                ${ICONS.plus}<span>${esc(t("addRound"))}</span>
              </button>
              <button type="button" class="glass-pill soft" data-action="open-bulk-paste-sheet">
                ${ICONS.list}<span>${esc(t("pasteList"))}</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }

    const awardeesRightHtml = `
      ${!isMember() ? `<button type="button" class="glass-circle" data-action="export-awardees-docx" aria-label="${esc(t("exportListDocx"))}" title="${esc(t("exportListDocx"))}">${ICONS.download}</button>` : ""}
      ${canManageEvents() ? renderEditPill("start-edit-awardees", t("edit")) : ""}
    `;

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="event"`),
        centerTitle: t("awardeeList"),
        rightHtml: awardeesRightHtml
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("awardeeList"))}</h1>
            <div class="page-subtitle">${esc(eventDetailHeading(ev))}</div>
          </div>

          ${rounds.length ? rounds.map((round, rIdx) => {
            const active = round.awardees.filter((a) => a.status !== "deferred");
            const arrivedCount = active.filter((a) => a.status === "arrived").length;
            return `
              <section class="section-block">
                <div class="section-head">
                  <h2 class="section-heading">${esc(round.title)}</h2>
                  ${showCount(active.length) ? `<span class="section-eyebrow">${arrivedCount}/${active.length}</span>` : ""}
                </div>
                <div>
                  ${round.awardees.map((aw, aIdx) => {
                    const meta = lookup.resolve(aw);
                    const isDeferred = meta.isDeferred;
                    const isArrived = aw.status === "arrived";
                    const isAbsent = aw.status === "absent";
                    const awardTxt = getUniversalAwardText(aw);
                    const showAward = awardTxt && !isAwardRedundantWithRound(awardTxt, round.title, round.awardees);
                    const rareNote = sanitizeRareNote(aw.note);
                    const sub = [showAward ? awardTxt : "", rareNote].filter(Boolean).join(" · ");
                    const statusLabel = isDeferred ? t("deferred") : (isArrived ? t("arrived") : (isAbsent ? t("attAbsent") : t("pending")));
                    const indicatorHtml = isDeferred
                      ? `<span class="check-hit" aria-label="${esc(`${aw.name}: ${t("deferred")}`)}"><span class="check-circle deferred">${ICONS.deferred}</span></span>`
                      : (canOperateLists()
                        ? `<button type="button" class="check-hit" data-action="cycle-awardee" data-round="${rIdx}" data-awardee="${aIdx}" aria-label="${esc(`${aw.name}: ${statusLabel}`)}"><span class="check-circle ${isArrived ? "checked" : (isAbsent ? "absent" : "")}" aria-hidden="true">${isAbsent ? ICONS.close : ICONS.check}</span></button>`
                        : `<span class="check-hit" aria-label="${esc(`${aw.name}: ${statusLabel}`)}"><span class="check-circle ${isArrived ? "checked" : (isAbsent ? "absent" : "")}" aria-hidden="true">${isAbsent ? ICONS.close : ICONS.check}</span></span>`);
                    const handoverChip = meta.isHandover
                      ? (canManageEvents()
                        ? `<button type="button" class="handover-sym" data-action="open-handover-sheet" data-event="${esc(ev.id)}" aria-label="${esc(t("handoverRequired"))}" title="${esc(t("initiateHandover"))}">${ICONS.swap}<span>${esc(t("handover"))}</span></button>`
                        : `<span class="handover-sym" aria-label="${esc(t("handoverRequired"))}" title="${esc(t("handoverRequired"))}">${ICONS.swap}<span>${esc(t("handover"))}</span></span>`)
                      : "";
                    return `
                      <div class="item-row ${isDeferred ? "dimmed" : ""}">
                        <div class="row-lead">
                          ${indicatorHtml}
                          <div class="row-stack">
                            <div class="row-primary">
                              <span class="aw-cls-col">${esc(aw.cls)}</span>
                              <span class="row-name">${esc(aw.name)}</span>
                              ${meta.isRepeat ? `<span class="repeat-badge" aria-label="${esc(t("repeatAwardee"))}" title="${esc(t("repeatAwardee"))}">${ICONS.layers}<span>×${meta.repeatCount}</span></span>` : ""}
                              ${handoverChip}
                            </div>
                            ${sub ? `<span class="row-sub" style="padding-inline-start:42px;">${esc(sub)}</span>` : ""}
                          </div>
                        </div>
                      </div>
                    `;
                  }).join("")}
                </div>
              </section>
            `;
          }).join("") : `<div class="row-sub">${esc(t("noAwardeesYet"))}</div>`}
        </div>
      </div>
    `;
  }

  // ===== SCREEN 3D: GUEST LIST ([EXPORT .DOCX] · [EDIT]) =====

  function renderGuestsScreen(ev) {
    const isEditing = state.editMode === "guests" && state.draft;
    const guests = isEditing ? state.draft.guests : (ev.guests || []);

    if (isEditing) {
      return `
        ${renderPageBar({
          leftHtml: renderCancelAction("cancel-edit"),
          centerTitle: t("editGuests"),
          rightHtml: renderDoneButton("save-guests", t("done")),
          isEdit: true
        })}

        <div class="page-scroll">
          <div class="page-inner edit-inner">
            <div class="edit-context-caption">${esc(eventDetailHeading(ev))}</div>

            <div class="compact-edit-list">
              ${guests.length ? guests.map((g, gIdx) => {
                const sub = [g.title, g.role].filter(Boolean).join(" · ");
                return `
                  <button type="button" class="compact-edit-row" data-action="open-guest-sheet" data-guest="${gIdx}">
                    <span class="row-stack" style="flex:1;min-inline-size:0;">
                      <span class="row-name">${esc(g.name || t("unnamedGuest"))}</span>
                      ${sub ? `<span class="row-sub">${esc(sub)}</span>` : ""}
                    </span>
                    <span class="nav-trailing">${ICONS.chevronRight}</span>
                  </button>
                `;
              }).join("") : `<div class="row-sub">${esc(t("noGuestsYet"))}</div>`}
            </div>

            <div class="inline-actions-row">
              <button type="button" class="glass-pill soft" data-action="open-guest-sheet-new">
                ${ICONS.plus}<span>${esc(t("addGuest"))}</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }

    const guestsRightHtml = `
      ${!isMember() ? `<button type="button" class="glass-circle" data-action="export-guests-docx" aria-label="${esc(t("exportListDocx"))}" title="${esc(t("exportListDocx"))}">${ICONS.download}</button>` : ""}
      ${canManageEvents() ? renderEditPill("start-edit-guests", t("edit")) : ""}
    `;

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="event"`),
        centerTitle: t("guestList"),
        rightHtml: guestsRightHtml
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("guestList"))}</h1>
            <div class="page-subtitle">${esc(eventDetailHeading(ev))}</div>
          </div>

          <div>
            ${guests.length ? guests.map((g, gIdx) => {
              const sub = [g.title, g.role].filter(Boolean).join(" · ");
              const statusTxt = g.arrived ? t("seated") : t("pending");
              const indicator = canOperateLists()
                ? `<button type="button" class="check-hit" data-action="toggle-guest" data-guest="${gIdx}" aria-label="${esc(`${g.name}: ${statusTxt}`)}"><span class="check-circle ${g.arrived ? "checked" : ""}" aria-hidden="true">${ICONS.check}</span></button>`
                : `<span class="check-hit" aria-label="${esc(`${g.name}: ${statusTxt}`)}"><span class="check-circle ${g.arrived ? "checked" : ""}" aria-hidden="true">${ICONS.check}</span></span>`;
              return `
                <div class="item-row">
                  <div class="row-lead">
                    ${indicator}
                    <div class="row-stack">
                      <span class="row-name">${esc(g.name)}</span>
                      ${sub ? `<span class="row-sub">${esc(sub)}</span>` : ""}
                    </div>
                  </div>
                </div>
              `;
            }).join("") : `<div class="row-sub">${esc(t("noGuestsYet"))}</div>`}
          </div>
        </div>
      </div>
    `;
  }

  // ===== SCREEN 3E: SCRIPT ([EXPORT POPOVER: CUE CARDS / A4 PDF / WORD] · [EDIT] + SPEAKER ATTRIBUTION) =====

  function renderScriptScreen(ev) {
    const isEditing = state.editMode === "script" && state.draft;
    const mcTeam = (ev.dutyTeams || []).find((tm) => tm.teamId === "mc-a" || tm.teamId === "mc-b" || tm.teamId === "mc-core" || String(tm.teamName || "").includes("司儀")) || (ev.dutyTeams || [])[0];
    const activeMcIds = mcTeam
      ? sortRosterEntries(mcTeam.members.filter((m) => m.onDuty), ev.id).map((m) => m.id)
      : [];
    const canEditThisScript = canManageEvents() || (isCoLead() && mcTeam && (mcTeam.teamId === getCoLeadTeamId() || (mcTeam.teamId === "mc-core" && getCoLeadTeamId() === "mc-a")));

    if (isEditing) {
      const blocks = state.draft.blocks || [];
      return `
        ${renderPageBar({
          leftHtml: renderCancelAction("cancel-edit"),
          centerTitle: t("editScript"),
          rightHtml: renderDoneButton("save-script", t("done")),
          isEdit: true
        })}

        <div class="page-scroll">
          <div class="page-inner edit-inner">
            <div class="edit-context-caption">${esc(eventDetailHeading(ev))}</div>

            <div class="field-stack">
              ${blocks.map((blk, bIdx) => {
                const isStage = blk.type === "stage";
                const refLabel = blk.type === "round"
                  ? t("beforeRound", { title: blk.roundTitle })
                  : (isStage ? t("stageNote") : (blk.label || t("spokenLine")));
                return `
                  <div class="script-edit-block">
                    <div class="script-edit-head">
                      <span class="script-edit-label ${isStage ? "stage" : ""}">${esc(refLabel)}</span>
                      <div class="row-controls" style="gap:6px;">
                        ${(!isStage && activeMcIds.length) ? `
                          <button type="button" class="hig-select-btn compact" data-action="open-hig-select" data-select-kind="script-speaker" data-block-idx="${bIdx}" aria-label="${esc(t("speakerLabel"))}">
                            <span>${esc(blk.speakerId ? ((getMember(blk.speakerId) && getMember(blk.speakerId).name) || blk.speakerId) : t("speakerAuto"))}</span>
                            ${ICONS.chevronUpDown}
                          </button>
                        ` : ""}
                        ${blk.removable ? `
                          <button type="button" class="icon-btn-subtle" data-action="draft-remove-script-block" data-block-idx="${bIdx}" aria-label="${esc(t("removeBlock"))}">
                            ${ICONS.close}
                          </button>
                        ` : ""}
                      </div>
                    </div>
                    <textarea class="field-textarea ${blk.type === "line" && !blk.removable ? "tall" : ""}" data-draft-script-block="${bIdx}" placeholder="${esc(isStage ? t("stageNotePh") : t("spokenLinePh"))}">${esc(blk.text || "")}</textarea>
                  </div>
                `;
              }).join("")}
            </div>

            <div class="inline-actions-row">
              <button type="button" class="glass-pill soft" data-action="draft-add-script-line">
                ${ICONS.plus}<span>${esc(t("addLine"))}</span>
              </button>
              <button type="button" class="glass-pill soft" data-action="draft-add-script-stage">
                ${ICONS.plus}<span>${esc(t("addStageNote"))}</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }

    // Read Mode: PURE TELEPROMPTER — Export available to ALL roles (incl. MCs & Teachers), Edit strictly far right
    const blocks = getScriptBlocks(ev);
    const roundsById = new Map((ev.awardRounds || []).map((r) => [r.id, r]));
    const scriptRightHtml = `
      ${renderExportPopoverTrigger(t("exportScript"))}
      ${canEditThisScript ? renderEditPill("start-edit-script", t("edit")) : ""}
    `;

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="event"`),
        centerTitle: t("script"),
        rightHtml: scriptRightHtml
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("script"))}</h1>
            <div class="page-subtitle">${esc(eventDetailHeading(ev))}</div>
          </div>

          ${activeMcIds.length ? `
            <div class="person-chips">
              ${activeMcIds.map((id) => renderPersonChip("student", id, { eventId: ev.id, subtle: true })).join("")}
            </div>
          ` : ""}

          <div class="script-flow">
            ${blocks.map((blk) => {
              const txt = String(blk.text || "").trim();
              const spkMem = blk.speakerId ? getMember(blk.speakerId) : null;
              const spkTag = spkMem ? `<div class="script-speaker-pill">${esc(spkMem.name)}</div>` : "";
              if (blk.type === "stage") {
                return txt ? `<p class="stage-direction">${esc(t("stageNotePrefix"))} ${esc(txt)}</p>` : "";
              }
              if (blk.type === "round") {
                const round = roundsById.get(blk.roundId);
                const activeAwardees = round ? round.awardees.filter((a) => a.status !== "deferred") : [];
                return `
                  <div class="script-segment">
                    ${spkTag}
                    ${txt ? `<p class="script-body">${esc(txt)}</p>` : ""}
                    ${activeAwardees.length ? `
                      <div class="script-names">
                        ${activeAwardees.map((aw) => {
                          const cls = aw.status === "absent" ? "omitted" : (aw.status === "pending" ? "pending" : "");
                          const extra = aw.note === "需核讀音" ? "（kiu4）" : "";
                          return `<span class="script-name ${cls}">${esc(aw.cls)} ${esc(aw.name)}${esc(extra)}</span>`;
                        }).join("")}
                      </div>
                    ` : ""}
                  </div>
                `;
              }
              return txt ? `<div class="script-segment">${spkTag}<p class="script-body">${esc(txt)}</p></div>` : "";
            }).join("")}
          </div>
        </div>
      </div>
    `;
  }

  // ===== SCREEN 3F: SESSION / SHIFTS & ZONES (OUTSIDE = PEOPLE, EXACT SKETCH PARITY #C4/#D1) =====

  function renderZoneCallout(ev, item, meta) {
    const actorId = getCurrentActorId();
    const isLeader = canManageEvents();
    const assignedIds = sortRosterEntries(Array.from(new Set(item.claimedIds || [])), ev.id);
    const target = Math.max(1, Number(item.target) || 1);
    const openCount = Math.max(0, target - assignedIds.length);
    const isClaimed = (item.claimedIds || []).includes(actorId);
    const isLeave = (item.leaveIds || []).includes(actorId);
    const isFull = assignedIds.length >= target;
    const subline = formatShiftSubline(item.title, item.time, item.venue);

    const realAvatarsHtml = assignedIds.map((id) => {
      const m = getMember(id) || SEED_MEMBERS_BY_ID.get(id);
      const label = m ? `${id} ${m.name}` : id;
      return `
        <button type="button" class="avatar-icon-btn" data-action="inspect-person" data-person-kind="student" data-person-id="${esc(id)}" data-event-context="${esc(ev.id)}" aria-label="${esc(label)}" title="${esc(label)}">
          ${renderAvatar("student", id, "chip", { eventId: ev.id })}
        </button>
      `;
    }).join("");

    const emptySlotsHtml = isLeader
      ? (openCount > 0
          ? Array.from({ length: openCount }, (_, idx) => `
              <button type="button" class="zone-empty-slot is-interactive ${idx === 0 ? "is-first-add" : ""}" data-action="open-zone-people-picker" data-shift-kind="${esc(meta.kind)}" data-shift-id="${esc(meta.shiftId)}" data-zone-id="${esc(item.id)}" aria-label="${esc(t("editZoneMembers"))}" title="${esc(t("editZoneMembers"))}">
                ${idx === 0 ? ICONS.plus : ""}
              </button>
            `).join("")
          : "")
      : Array.from({ length: openCount }, () => `<span class="zone-empty-slot is-passive" aria-hidden="true"></span>`).join("");

    const capPillHtml = isLeader
      ? `<button type="button" class="zone-callout-cap ${isFull ? "is-full" : ""}" data-action="open-zone-people-picker" data-shift-kind="${esc(meta.kind)}" data-shift-id="${esc(meta.shiftId)}" data-zone-id="${esc(item.id)}" aria-label="${esc(t("editZoneMembers"))}" title="${esc(t("editZoneMembers"))}">${ICONS.people}<span>${assignedIds.length}<span class="zone-cap-sep">/${target}</span></span></button>`
      : `<span class="zone-callout-cap is-static ${isFull ? "is-full" : ""}" aria-hidden="true">${ICONS.people}<span>${assignedIds.length}<span class="zone-cap-sep">/${target}</span></span></span>`;

    let memberActionHtml = "";
    if (!isLeader) {
      if (isClaimed) {
        memberActionHtml = `
          <button type="button" class="zone-join-btn is-joined" data-action="toggle-zone-join" data-shift-kind="${esc(meta.kind)}" data-shift-id="${esc(meta.shiftId)}" data-zone-id="${esc(item.id)}">
            ${ICONS.check}<span>${esc(t("joinedShift"))}</span>
          </button>
        `;
      } else if (isFull) {
        memberActionHtml = `
          <button type="button" class="zone-join-btn" disabled>
            <span>${esc(t("shiftFull"))}</span>
          </button>
        `;
      } else {
        memberActionHtml = `
          <button type="button" class="zone-join-btn is-open" data-action="toggle-zone-join" data-shift-kind="${esc(meta.kind)}" data-shift-id="${esc(meta.shiftId)}" data-zone-id="${esc(item.id)}">
            <span>${esc(isLeave ? t("reclaimShift") : t("joinShift"))}</span>
          </button>
        `;
      }
    }

    return `
      <article class="zone-callout" data-zone-id="${esc(item.id)}">
        <div class="zone-callout-top">
          <button type="button" class="zone-callout-head" data-action="open-zone-detail" data-shift-kind="${esc(meta.kind)}" data-shift-id="${esc(meta.shiftId)}" data-zone-id="${esc(item.id)}">
            <span class="zone-callout-head-copy">
              <span class="zone-callout-title">${esc(item.title)}</span>
              ${subline ? `<span class="zone-callout-sub">${esc(subline)}</span>` : ""}
            </span>
          </button>
          <div class="zone-callout-trail">
            ${capPillHtml}
            <button type="button" class="zone-callout-chevron-btn" data-action="open-zone-detail" data-shift-kind="${esc(meta.kind)}" data-shift-id="${esc(meta.shiftId)}" data-zone-id="${esc(item.id)}" aria-label="${esc(item.title)}">
              ${ICONS.chevronRight}
            </button>
          </div>
        </div>

        <div class="zone-slots-row" role="group" aria-label="${esc(item.title)}">
          ${realAvatarsHtml}
          ${emptySlotsHtml}
        </div>

        ${memberActionHtml}
      </article>
    `;
  }

  function renderShiftsScreen(ev) {
    const isEditing = state.editMode === "shifts" && state.draft;
    const sourceEv = isEditing ? state.draft : ev;

    if (sourceEv.dayShifts) {
      const activeShiftIdx = Math.max(0, sourceEv.dayShifts.findIndex((d) => d.id === state.infoDayShiftId));
      const activeShift = sourceEv.dayShifts[activeShiftIdx] || sourceEv.dayShifts[0];
      const sessionMeta = getDatedSessionMeta(ev, activeShift);

      if (isEditing) {
        return `
          ${renderPageBar({
            leftHtml: renderCancelAction("cancel-edit"),
            centerTitle: t("editSession", { name: sessionMeta.short }),
            rightHtml: renderDoneButton("save-shifts", t("done")),
            isEdit: true
          })}

          <div class="page-scroll">
            <div class="page-inner edit-inner">
              <div class="compact-edit-list">
                ${activeShift.zones.length ? activeShift.zones.map((z, zIdx) => `
                  <button type="button" class="compact-edit-row" data-action="open-shift-sheet" data-shift-kind="day" data-shift-idx="${activeShiftIdx}" data-item-idx="${zIdx}">
                    <span class="row-stack" style="flex:1;min-inline-size:0;">
                      <span class="row-name">${esc(z.title || t("untitledZone"))}</span>
                      <span class="row-sub">${esc(formatShiftSubline(z.title, z.time, z.venue, t("targetN", { n: z.target })))}</span>
                    </span>
                    <span class="nav-trailing">${ICONS.chevronRight}</span>
                  </button>
                `).join("") : `<div class="row-sub">${esc(t("noZonesInSession"))}</div>`}
              </div>

              <div class="inline-actions-row">
                <button type="button" class="glass-pill soft" data-action="open-shift-sheet-new">
                  ${ICONS.plus}<span>${esc(t("addZone"))}</span>
                </button>
              </div>
            </div>
          </div>
        `;
      }

      const dayRightHtml = canEditShifts() ? `
        <button type="button" class="glass-circle" data-action="copy-arrival-notice" data-event="${esc(ev.id)}" aria-label="${esc(t("copyArrivalNotice"))}" title="${esc(t("copyArrivalNotice"))}">${ICONS.send}</button>
        ${renderInstantCopyCircle(ev.id, "shifts")}
        ${renderEditPill("start-edit-shifts", t("edit"))}
      ` : "";

      return `
        ${renderPageBar({
          leftHtml: renderBackCircle("go-screen", `data-screen="event"`),
          centerTitle: sessionMeta.short,
          rightHtml: dayRightHtml
        })}

        <div class="page-scroll">
          <div class="page-inner">
            <div class="page-header">
              <h1 class="page-title">${esc(sessionMeta.short)}</h1>
              <div class="page-subtitle">${esc([cleanEventTitle(ev), activeShift.summary].filter(Boolean).join(" · "))}</div>
            </div>

            <div class="zone-callout-list">
              ${activeShift.zones.map((z) => renderZoneCallout(ev, z, { kind: "day", shiftId: activeShift.id })).join("")}
            </div>
          </div>
        </div>
      `;
    }

    const poolShifts = sourceEv.poolShifts || [];
    const corePosts = sourceEv.corePosts || [];

    if (isEditing) {
      return `
        ${renderPageBar({
          leftHtml: renderCancelAction("cancel-edit"),
          centerTitle: t("editShiftsZones"),
          rightHtml: renderDoneButton("save-shifts", t("done")),
          isEdit: true
        })}

        <div class="page-scroll">
          <div class="page-inner edit-inner">
            <div class="edit-context-caption">${esc(eventDetailHeading(ev))}</div>

            <div class="compact-edit-list">
              ${poolShifts.length ? poolShifts.map((shift, sIdx) => `
                <button type="button" class="compact-edit-row" data-action="open-shift-sheet" data-shift-kind="pool" data-shift-idx="0" data-item-idx="${sIdx}">
                  <span class="row-stack" style="flex:1;min-inline-size:0;">
                    <span class="row-name">${esc(shift.title || t("untitledShift"))}</span>
                    <span class="row-sub">${esc(formatShiftSubline(shift.title, shift.time, shift.venue, t("targetN", { n: shift.target })))}</span>
                  </span>
                  <span class="nav-trailing">${ICONS.chevronRight}</span>
                </button>
              `).join("") : `<div class="row-sub">${esc(t("noShiftsYet"))}</div>`}
            </div>

            <div class="inline-actions-row">
              <button type="button" class="glass-pill soft" data-action="open-shift-sheet-new">
                ${ICONS.plus}<span>${esc(t("addShift"))}</span>
              </button>
            </div>
          </div>
        </div>
      `;
    }

    const shiftsRightHtml = canEditShifts() ? `
      <button type="button" class="glass-circle" data-action="copy-arrival-notice" data-event="${esc(ev.id)}" aria-label="${esc(t("copyArrivalNotice"))}" title="${esc(t("copyArrivalNotice"))}">${ICONS.send}</button>
      ${renderInstantCopyCircle(ev.id, "shifts")}
      ${renderEditPill("start-edit-shifts", t("edit"))}
    ` : "";

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="event"`),
        centerTitle: t("shiftsZones"),
        rightHtml: shiftsRightHtml
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("shiftsZones"))}</h1>
            <div class="page-subtitle">${esc(eventDetailHeading(ev))}</div>
          </div>

          ${corePosts.length ? `
            <section class="section-block">
              <h2 class="section-heading section-heading-icon">${ICONS.flag}<span>${esc(t("assignedLeads"))}</span></h2>
              <div>
                ${corePosts.map((post, idx) => {
                  const m = getMember(post.id);
                  const cleanRole = displayDutyRole(post.role);
                  const canEditCore = canManageEvents() || (isCoLead() && m && m.team === getCoLeadTeamName());
                  return `
                    <div class="item-row">
                      <div class="row-lead">
                        ${renderPersonChip("student", post.id, { eventId: ev.id })}
                        <div class="row-stack">
                          <span class="row-name">${esc(m ? m.name : post.id)}</span>
                          ${cleanRole ? `<span class="row-sub">${esc(cleanRole)}</span>` : ""}
                        </div>
                      </div>
                      ${renderAttendanceStatusControl(
                        post.status,
                        `data-att-kind="core" data-att-core-idx="${idx}" data-att-current="${esc(post.status)}"`,
                        canEditCore
                      )}
                    </div>
                  `;
                }).join("")}
              </div>
            </section>
          ` : ""}

          <section class="section-block">
            ${corePosts.length ? `<h2 class="section-heading section-heading-icon">${ICONS.hand}<span>${esc(t("signUpShifts"))}</span></h2>` : ""}
            <div class="zone-callout-list">
              ${poolShifts.length
                ? poolShifts.map((shift) => renderZoneCallout(ev, shift, { kind: "pool", shiftId: "pool" })).join("")
                : `<div class="row-sub">${esc(t("noShiftsYet"))}</div>`
              }
            </div>
          </section>
        </div>
      </div>
    `;
  }

  // ===== SCREEN 3G: ZONE DETAIL / DUTY CARD (INSIDE = SINGLE ZONE ONLY, ZERO CROSS-ZONE TABS, EDIT FOR LEADS/TEACHERS #D2/#D3) =====

  function resolveActiveCardZone(ev) {
    if (!ev) return null;
    if (ev.dayShifts && ev.dayShifts.length) {
      const shift = ev.dayShifts.find((d) => d.id === state.infoDayShiftId) || ev.dayShifts[0];
      const zone = shift.zones.find((z) => z.id === state.selectedCardZoneId) || shift.zones[0];
      if (!zone) return null;
      return { kind: "day", shift, item: zone, subtitle: getDatedSessionMeta(ev, shift).full };
    }
    if (ev.poolShifts && ev.poolShifts.length) {
      const shift = ev.poolShifts.find((s) => s.id === state.selectedCardZoneId) || ev.poolShifts[0];
      if (!shift) return null;
      return { kind: "pool", shift: null, item: shift, subtitle: eventDetailHeading(ev) };
    }
    return null;
  }

  function renderCardScreen(ev) {
    const resolved = resolveActiveCardZone(ev);
    if (!resolved) return renderEventScreen(ev);

    const { kind, item, subtitle } = resolved;
    const actorId = getCurrentActorId();
    const isEditing = state.editMode === "card" && state.draft;
    const backTarget = state.cardReturnScreen || "shifts";

    if (isEditing) {
      const d = state.draft;
      const leaderChoices = sortRosterEntries(
        state.members.filter((m) => m.team === "主席" || isStudentGroupLead(m)),
        ev.id
      );
      const rules = Array.isArray(d.authority) ? d.authority : [];
      return `
        ${renderPageBar({
          leftHtml: renderCancelAction("cancel-edit"),
          centerTitle: t("editZone"),
          rightHtml: renderDoneButton("save-card-zone", t("done")),
          isEdit: true
        })}

        <div class="page-scroll">
          <div class="page-inner edit-inner">
            <div class="edit-context-caption">${esc(subtitle)}</div>

            <div class="ed-form">
              <section class="ed-section">
                <input class="ed-title-input" type="text" value="${esc(d.title)}" data-zone-draft="title" placeholder="${esc(t("zoneTitle"))}" aria-label="${esc(t("zoneTitle"))}">

                <div class="ed-time-venue-row">
                  <div class="ed-field-well">
                    ${ICONS.clock}
                    <input class="ed-field-input" type="text" value="${esc(d.time)}" data-zone-draft="time" placeholder="${esc(t("timePh"))}" aria-label="${esc(t("timePh"))}">
                  </div>
                  <div class="ed-field-well">
                    ${ICONS.pin}
                    <input class="ed-field-input" type="text" value="${esc(d.venue)}" data-zone-draft="venue" placeholder="${esc(t("venue"))}" aria-label="${esc(t("venue"))}">
                  </div>
                </div>

                <div class="ed-time-venue-row">
                  <div class="ed-field-well">
                    ${ICONS.people}
                    <input class="ed-field-input" type="number" min="1" max="50" value="${esc(d.target)}" data-zone-draft="target" placeholder="${esc(t("targetSlots"))}" aria-label="${esc(t("targetSlots"))}">
                  </div>
                  <div class="ed-field-well">
                    ${ICONS.flag}
                    <button type="button" class="hig-select-btn fill" data-action="open-hig-select" data-select-kind="zone-contact" aria-label="${esc(t("zoneLead"))}">
                      <span>${esc(d.contactId ? (() => { const m = leaderChoices.find((x) => x.id === d.contactId); return m ? `${m.id} ${m.name}` : d.contactId; })() : "—")}</span>
                      ${ICONS.chevronUpDown}
                    </button>
                  </div>
                </div>
              </section>

              <section class="ed-section">
                <div class="section-eyebrow">${esc(t("zoneBriefing"))}</div>
                <textarea class="field-textarea" style="background-color:var(--ca-recessed);box-shadow:none;" data-zone-draft="desc" placeholder="${esc(t("dutiesPh"))}" aria-label="${esc(t("zoneBriefing"))}">${esc(d.desc || "")}</textarea>
              </section>

              <section class="ed-section">
                <div class="section-eyebrow">${esc(t("zoneRules"))}</div>
                <div class="ed-link-list">
                  ${rules.map((line, rIdx) => `
                    <div class="zone-rule-edit-row">
                      <div class="ed-field-well">
                        <textarea class="ed-field-textarea" rows="1" data-zone-rule-idx="${rIdx}" placeholder="${esc(t("rulePh"))}" aria-label="${esc(t("zoneRules"))}">${esc(line)}</textarea>
                      </div>
                      <button type="button" class="shift-remove-btn" data-action="zone-draft-remove-rule" data-rule-idx="${rIdx}" aria-label="${esc(t("remove"))}">
                        ${ICONS.close}
                      </button>
                    </div>
                  `).join("")}
                </div>
                <button type="button" class="ed-flat-add-btn" data-action="zone-draft-add-rule">
                  ${ICONS.plus}<span>${esc(t("addRule"))}</span>
                </button>
              </section>
            </div>
          </div>
        </div>
      `;
    }

    const canEdit = canEditZoneDetail(ev, item);
    const isClaimed = (item.claimedIds || []).includes(actorId);
    const isLeave = (item.leaveIds || []).includes(actorId);
    const showMemberLeaveBtn = !canManageEvents() && (isClaimed || isLeave);
    const leadMember = item.contactId ? (getMember(item.contactId) || SEED_MEMBERS_BY_ID.get(item.contactId)) : null;

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="${esc(backTarget)}"`),
        centerTitle: t("dutyCard"),
        rightHtml: canEdit ? renderEditPill("start-edit-card", t("edit")) : ""
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(item.title)}</h1>
            <div class="page-subtitle">${esc(subtitle)}</div>
          </div>

          <div class="meta-stack">
            ${item.time ? `<div class="meta-row">${ICONS.clock}<span>${esc(item.time)}</span></div>` : ""}
            ${item.venue && !isVenueCoveredByTitle(item.title, item.venue) ? `<div class="meta-row">${ICONS.pin}<span>${esc(item.venue)}</span></div>` : ""}
            ${(item.contactId || item.contact) ? `
              <div class="meta-row">
                ${ICONS.flag}
                ${item.contactId ? `
                  <span style="display:inline-flex;align-items:center;gap:6px;">
                    ${renderPersonChip("student", item.contactId, { eventId: ev.id, subtle: true })}
                    <span>${esc(leadMember ? leadMember.name : item.contact)}</span>
                  </span>
                ` : `<span>${esc(item.contact)}</span>`}
              </div>
            ` : ""}
          </div>

          ${item.desc ? `<p class="spec-value">${esc(item.desc)}</p>` : ""}

          ${(item.authority && item.authority.length) ? `
            <ul class="authority-list">${item.authority.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>
          ` : ""}

          ${showMemberLeaveBtn ? `
            <div class="duty-card-secondary">
              <button type="button" class="quiet-leave-btn ${isLeave ? "is-leave" : ""}" data-action="toggle-zone-leave" data-shift-kind="${esc(kind)}" data-zone-id="${esc(item.id)}">
                ${isLeave ? ICONS.check : ICONS.leave}
                <span>${esc(isLeave ? t("resumeDuty") : t("reportLeave"))}</span>
              </button>
            </div>
          ` : ""}
        </div>
      </div>
    `;
  }

  // ===== SCREEN 3H: UNIFIED ROLE-BASED DEBRIEF =====

  function getNomineeOptionsForEvent(ev) {
    const actorId = getCurrentActorId();
    const rosterIds = getEventRosterIds(ev);
    const list = rosterIds.map((id) => getMember(id)).filter((m) => m && m.id !== actorId);
    if (list.length) return list;
    return state.members.filter((m) => m.id !== actorId).slice(0, 12);
  }

  function renderDebriefScreen(ev) {
    const primaryLabel = isTeacher() ? t("closeOut") : t("myDebrief");
    const tabs = [
      { id: "my", label: primaryLabel },
      { id: "recognitions", label: t("recognitions") }
    ];

    if (state.debriefTab !== "my" && state.debriefTab !== "recognitions") {
      state.debriefTab = "my";
    }

    const eventPraises = state.praises.filter((p) => p.eventId === ev.id);
    const categoryIssues = state.issues.filter((i) => i.category === ev.category).slice().reverse();
    const nomineeOptions = getNomineeOptionsForEvent(ev);
    if (nomineeOptions.length && !nomineeOptions.some((m) => m.id === state.checkout.nomineeId)) {
      state.checkout.nomineeId = nomineeOptions[0].id;
    }

    const inStep2 = state.debriefTab === "my" && isTwoStepDebrief() && state.debriefStep === 2;
    const backLeftHtml = inStep2
      ? renderBackCircle("debrief-prev-step")
      : renderBackCircle("go-screen", `data-screen="${esc(state.debriefReturnScreen || "event")}"`);

    let bodyHtml = "";
    let dockHtml = "";

    const activeNominee = nomineeOptions.find((m) => m.id === state.checkout.nomineeId) || nomineeOptions[0];
    const renderSignOutFields = () => `
      <div class="ed-form" style="gap:24px;">
        <section class="ed-section">
          <div class="section-eyebrow">${esc(t("skillsSection"))}</div>
          <div class="choice-group" role="group" aria-label="${esc(t("skillsPractised"))}">
            ${GROWTH_SKILL_META.map((sk) => {
              const active = state.checkout.growth.includes(sk.id);
              const lbl = I18N ? I18N.fmtSkillLabel(sk.id) : sk.id;
              return `
                <button type="button" class="choice-chip ${active ? "active" : ""}" data-action="toggle-growth" data-skill="${esc(sk.id)}" aria-pressed="${active}">
                  ${ICONS[sk.icon]}
                  <span>${esc(lbl)}</span>
                </button>
              `;
            }).join("")}
          </div>
        </section>

        <section class="ed-section">
          <div class="section-eyebrow">${esc(t("onSiteSection"))}</div>
          <div class="hig-form-group">
            <label class="hig-form-row hig-toggle-row">
              <span class="hig-toggle-lead">
                <span class="form-row-icon" aria-hidden="true">${ICONS.alert}</span>
                <span class="hig-row-title">${esc(t("onSiteIssue"))}</span>
              </span>
              <input type="checkbox" switch class="hig-switch" ${state.checkout.hasIssue ? "checked" : ""} data-action-change="toggle-checkout-issue" aria-label="${esc(t("onSiteIssue"))}">
            </label>
            ${state.checkout.hasIssue ? `
              <div class="hig-form-row">
                <input class="hig-row-input" type="text" value="${esc(state.checkout.blocker)}" data-checkout-field="blocker" placeholder="${esc(t("issueNote"))}" aria-label="${esc(t("issueNote"))}">
              </div>
            ` : ""}
          </div>
        </section>

        <section class="ed-section">
          <div class="section-eyebrow">${esc(t("recogniseSection"))}</div>
          <div class="hig-form-group">
            <div class="hig-form-row">
              <span class="form-row-icon" aria-hidden="true">${ICONS.star}</span>
              <button type="button" id="debrief-nominee-select" class="hig-select-btn fill" data-action="open-hig-select" data-select-kind="debrief-nominee" aria-label="${esc(t("recogniseTeammate"))}">
                <span>${esc(activeNominee ? `${activeNominee.id} ${activeNominee.name}` : "—")}</span>
                ${ICONS.chevronUpDown}
              </button>
            </div>
          </div>
          <div class="choice-group" role="radiogroup" aria-label="${esc(t("recognitionTag"))}">
            ${PRAISE_TAG_META.map((tag) => {
              const active = state.checkout.praiseTag === tag.id;
              const lbl = I18N ? I18N.fmtPraiseTag(tag.id) : tag.id;
              return `
                <button type="button" class="choice-chip ${active ? "active" : ""}" data-action="set-praise-tag" data-tag="${esc(tag.id)}" role="radio" aria-checked="${active}">
                  ${ICONS[tag.icon]}
                  <span>${esc(lbl)}</span>
                </button>
              `;
            }).join("")}
          </div>
        </section>
      </div>
    `;

    const renderCloseOutFields = () => `
      <div class="ed-form" style="gap:20px;">
        <div class="hig-form-group">
          <div class="hig-form-row is-top">
            <span class="form-row-icon" style="margin-block-start:4px;" aria-hidden="true">${ICONS.check}</span>
            <textarea class="hig-row-textarea" data-closeout-field="keep" placeholder="${esc(t("wentWell"))}" aria-label="${esc(t("wentWell"))}">${esc(state.closeout.keep)}</textarea>
          </div>
          <div class="hig-form-row is-top">
            <span class="form-row-icon" style="margin-block-start:4px;" aria-hidden="true">${ICONS.refresh}</span>
            <div style="flex:1;min-inline-size:0;display:flex;flex-direction:column;gap:8px;">
              ${V28 ? V28.renderDebriefQuickChips(state.closeout.fix || "", t) : ""}
              <textarea class="hig-row-textarea" data-closeout-field="fix" placeholder="${esc(t("fixNextTime"))}" aria-label="${esc(t("fixNextTime"))}">${esc(state.closeout.fix)}</textarea>
            </div>
          </div>
        </div>
      </div>
    `;

    if (state.debriefTab === "my") {
      if (isTeacher()) {
        bodyHtml = renderCloseOutFields();
        dockHtml = `
          <div class="bottom-dock">
            <div class="bottom-dock-inner">
              <button type="button" class="cta-pill" data-action="submit-teacher-closeout" data-event="${esc(ev.id)}">
                ${ICONS.check}
                <span>${esc(t("submitCloseOut"))}</span>
              </button>
            </div>
          </div>
        `;
      } else if (isTwoStepDebrief()) {
        const stepHeader = `
          <div class="step-bar">
            <span class="step-caption">${esc(t("stepOf2", { n: state.debriefStep }))}</span>
            <span class="step-dots" aria-hidden="true">
              <span class="step-dot active"></span>
              <span class="step-dot ${state.debriefStep === 2 ? "active" : ""}"></span>
            </span>
          </div>
        `;
        if (state.debriefStep === 1) {
          bodyHtml = `${stepHeader}${renderSignOutFields()}`;
          dockHtml = `
            <div class="bottom-dock">
              <div class="bottom-dock-inner">
                <button type="button" class="cta-pill" data-action="debrief-next-step">
                  <span>${esc(t("continue"))}</span>
                  ${ICONS.chevronRight}
                </button>
              </div>
            </div>
          `;
        } else {
          bodyHtml = `${stepHeader}${renderCloseOutFields()}`;
          dockHtml = `
            <div class="bottom-dock">
              <div class="bottom-dock-inner">
                <button type="button" class="cta-pill" data-action="submit-unified-debrief" data-event="${esc(ev.id)}">
                  ${ICONS.check}
                  <span>${esc(t("submitDebrief"))}</span>
                </button>
              </div>
            </div>
          `;
        }
      } else {
        bodyHtml = renderSignOutFields();
        dockHtml = `
          <div class="bottom-dock">
            <div class="bottom-dock-inner">
              <button type="button" class="cta-pill" data-action="submit-unified-debrief" data-event="${esc(ev.id)}">
                ${ICONS.check}
                <span>${esc(t("submitDebrief"))}</span>
              </button>
            </div>
          </div>
        `;
      }
    } else {
      bodyHtml = `
        <div>
          ${eventPraises.length ? eventPraises.map((p) => `
            <div class="feed-entry">
              <div class="section-head centered">
                <div class="row-lead" style="gap:8px;">
                  ${renderPersonChip("student", p.nomineeId, { eventId: ev.id, subtle: true })}
                  <span class="row-name">${esc(p.nomineeName)}</span>
                </div>
                ${p.byId ? renderPersonChip("student", p.byId, { eventId: ev.id }) : `<span class="row-end">${esc(p.byName || "")}</span>`}
              </div>
              <span class="row-sub">${esc(I18N ? I18N.fmtPraiseTag(p.tag) : p.tag)}</span>
            </div>
          `).join("") : `<span class="row-sub">${esc(t("noRecognitionsYet"))}</span>`}
        </div>
      `;
    }

    return `
      ${renderPageBar({
        leftHtml: backLeftHtml,
        centerTitle: t("debrief")
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("debrief"))}</h1>
            <div class="page-subtitle">${esc(eventDetailHeading(ev))}</div>
          </div>

          <div class="segmented" role="tablist" aria-label="${esc(t("debrief"))}">
            ${tabs.map((tab) => `
              <button type="button" role="tab" aria-selected="${state.debriefTab === tab.id}" class="seg-item ${state.debriefTab === tab.id ? "active" : ""}" data-action="set-debrief-tab" data-tab="${tab.id}">
                ${esc(tab.label)}
              </button>
            `).join("")}
          </div>

          ${bodyHtml}
        </div>
      </div>

      ${dockHtml}
    `;
  }

  // ===== SCREEN 4: NEW / EDIT EVENT (CALM ZERO-STROKE TWO-LAYER ARCHITECTURE #A2-#A7, #C3) =====

  function renderEventEditorScreen() {
    const ed = state.eventEditor;
    if (!ed) return renderEventScreen(getCurrentEvent());

    const chairs = sortRosterEntries(
      state.members.filter((m) => m.team === "主席")
    );
    const activeLeadIds = Array.isArray(ed.leadIds) && ed.leadIds.length
      ? ed.leadIds
      : (ed.leadId ? [ed.leadId] : []);

    const assignedTeachers = (ed.teacherCodes || []).map((code) => {
      const tch = getTeacher(code);
      return {
        code,
        label: tch ? displayTeacherName(tch) : code,
        isInternal: tch ? isInternalCaTeacher(tch) : (code === "LFL" || code === "LCY" || code === "THY")
      };
    });
    const recTeamIds = Array.from(getRecommendedTeamIds(ed.eventId || null));
    const curTeamsKey = [...(ed.selectedTeamIds || [])].sort().join(",");
    const recTeamsKey = [...recTeamIds].sort().join(",");
    const teamsDifferFromRotation = recTeamIds.length > 0 && curTeamsKey !== recTeamsKey;

    const shifts = Array.isArray(ed.shifts) && ed.shifts.length
      ? ed.shifts
      : [{ id: "shift-1", jobType: "reception", title: "", target: 6 }];
    const mods = ed.enabledModules || { script: ed.track === "Standard", awardees: ed.track === "Standard", guests: ed.track === "Standard" };
    const materials = Array.isArray(ed.materials) ? ed.materials : [];
    const showEndDate = Boolean(ed.showEndDate || ed.endDateIso);

    return `
      ${renderPageBar({
        leftHtml: renderCancelAction("cancel-event-editor"),
        centerTitle: ed.isNew ? t("newEvent") : t("editEvent"),
        rightHtml: renderDoneButton("save-event-editor", ed.isNew ? t("create") : t("done")),
        isEdit: true
      })}

      <div class="page-scroll">
        <div class="page-inner edit-inner">
          <div class="ed-form">
            <section class="ed-section">
              <div class="hig-form-group">
                <div class="hig-form-row">
                  <input class="hig-row-title-input" type="text" value="${esc(ed.name)}" data-ed-field="name" placeholder="${esc(t("eventTitle"))}" aria-label="${esc(t("eventTitle"))}">
                  ${ed.isNew ? `
                    <button type="button" class="icon-btn-subtle" popovertarget="dup-template-popover" data-popover-align="end" aria-label="${esc(t("duplicateLastBtn"))}" title="${esc(t("duplicateLastBtn"))}">
                      ${ICONS.history}
                    </button>
                  ` : ""}
                </div>
                <div class="hig-form-row">
                  <span class="hig-row-label">${esc(t("formVenueLabel"))}</span>
                  <input class="hig-row-input" type="text" value="${esc(ed.venue)}" data-ed-field="venue" placeholder="${esc(t("venue"))}" aria-label="${esc(t("venue"))}">
                </div>
                <div class="hig-form-row" data-action="open-date-cell">
                  <span class="hig-row-label">${esc(t("formDateLabel"))}</span>
                  <input class="hig-row-input is-date" type="date" value="${esc(ed.dateIso)}" data-ed-field="dateIso" aria-label="${esc(t("startDate"))}">
                  ${!showEndDate ? `
                    <button type="button" class="hig-inline-action" data-action="ed-show-end-date">
                      ${ICONS.plus}<span>${esc(t("formEndDateLabel"))}</span>
                    </button>
                  ` : ""}
                </div>
                ${showEndDate ? `
                  <div class="hig-form-row" data-action="open-date-cell">
                    <span class="hig-row-label">${esc(t("formEndDateLabel"))}</span>
                    <input class="hig-row-input is-date" type="date" value="${esc(ed.endDateIso || "")}" data-ed-field="endDateIso" aria-label="${esc(t("endDate"))}">
                    <button type="button" class="icon-btn-subtle" data-action="ed-clear-end-date" aria-label="${esc(t("clearEndDate"))}" title="${esc(t("clearEndDate"))}">
                      ${ICONS.close}
                    </button>
                  </div>
                ` : ""}
                <div class="hig-form-row">
                  <span class="hig-row-label">${esc(t("formTimeLabel"))}</span>
                  <input class="hig-row-input" type="text" value="${esc(ed.assembly)}" data-ed-field="assembly" placeholder="${esc(t("assemblyTime"))}" aria-label="${esc(t("assemblyTime"))}">
                </div>
              </div>
            </section>

            <div class="segmented" role="radiogroup" aria-label="${esc(t("trackLabel"))}">
              <button type="button" class="seg-item ${ed.track === "Standard" ? "active" : ""}" data-action="ed-set-track" data-track="Standard" role="radio" aria-checked="${ed.track === "Standard"}">
                ${esc(t("trackStandard"))}
              </button>
              <button type="button" class="seg-item ${ed.track === "Special" ? "active" : ""}" data-action="ed-set-track" data-track="Special" role="radio" aria-checked="${ed.track === "Special"}">
                ${esc(t("trackSpecial"))}
              </button>
            </div>

            <section class="ed-section">
              <div class="section-eyebrow">${esc(t("people"))}</div>
              <div class="hig-form-group">
                <div class="hig-form-row is-wrap">
                  <span class="hig-row-label">${esc(t("formLeadLabel"))}</span>
                  <div class="lead-pick-group" role="group" aria-label="${esc(t("eventLead"))}">
                    ${chairs.map((m) => {
                      const active = activeLeadIds.includes(m.id);
                      return `
                        <button type="button" class="lead-pick-chip ${active ? "selected" : ""}" data-action="ed-toggle-lead" data-lead-id="${esc(m.id)}" role="checkbox" aria-checked="${active}">
                          <span>${esc(m.name)}</span>
                        </button>
                      `;
                    }).join("")}
                  </div>
                </div>
                <div class="hig-form-row is-wrap">
                  <span class="hig-row-label">${esc(t("formTeachersLabel"))}</span>
                  <div class="ed-teacher-list" aria-label="${esc(t("teachers"))}">
                    ${assignedTeachers.map((item) => `
                      <button type="button" class="ed-teacher-pill ${item.isInternal ? "internal" : "external"}" data-action="ed-remove-teacher" data-code="${esc(item.code)}" aria-label="${esc(`${t("remove")} ${item.label}`)}" title="${esc(`${t("remove")} ${item.label}`)}">
                        <span>${esc(item.label)}</span>
                        ${ICONS.close}
                      </button>
                    `).join("")}
                    <button type="button" class="ed-add-teacher-chip" data-action="open-pick-teachers-sheet">
                      ${ICONS.plus}
                      <span>${esc(t("addTeacher"))}</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            ${ed.track === "Standard" ? `
              <section class="ed-section">
                <div class="section-head centered">
                  <div class="section-eyebrow">${esc(t("dutyTeams"))}</div>
                  ${teamsDifferFromRotation ? `
                    <button type="button" class="text-link" data-action="ed-apply-fair-rotation">${esc(t("resetRotation"))}</button>
                  ` : ""}
                </div>
                <div class="team-tile-grid" role="group" aria-label="${esc(t("dutyTeams"))}">
                  ${TEAMS.map((tm) => {
                    const active = ed.selectedTeamIds.includes(tm.id);
                    const color = getTeamColor(tm.name);
                    return `
                      <button type="button" class="team-tile ${active ? "selected" : ""}" style="--tile-color:${color};" data-action="ed-toggle-team-chip" data-team-id="${esc(tm.id)}" aria-pressed="${active}" title="${esc(formatTeamLabel(tm.name))}">
                        <span class="team-tile-dot" aria-hidden="true"></span>
                        <span>${esc(formatTeamLabel(tm.name))}</span>
                      </button>
                    `;
                  }).join("")}
                </div>
              </section>
            ` : `
              <section class="ed-section">
                <div class="section-eyebrow">${esc(t("shiftsZones"))}</div>
                <div class="hig-form-group">
                  ${shifts.map((sh, sIdx) => {
                    const jobMeta = getShiftJobTypeMeta(sh.jobType);
                    const jobLabel = I18N ? I18N.fmtJobTypeLabel(jobMeta.id) : jobMeta.label;
                    const canRemove = shifts.length > 1;
                    return `
                      <div class="hig-form-row hig-shift-row">
                        <button type="button" class="hig-select-btn shift-job-trigger" style="--job-color:${jobMeta.color};" data-action="open-hig-select" data-select-kind="ed-shift-job" data-shift-idx="${sIdx}" aria-label="${esc(t("jobType"))}">
                          <span class="shift-job-dot" aria-hidden="true"></span>
                          <span>${esc(jobLabel)}</span>
                          ${ICONS.chevronUpDown}
                        </button>
                        <input class="hig-row-input" type="text" value="${esc(sh.title)}" data-ed-shift-idx="${sIdx}" data-ed-shift-field="title" placeholder="${esc(t("shiftTitle"))}" aria-label="${esc(t("shiftTitle"))}">
                        <span class="shift-target-cell">
                          ${ICONS.people}
                          <input class="shift-target-input" type="number" min="1" max="50" value="${esc(sh.target)}" data-ed-shift-idx="${sIdx}" data-ed-shift-field="target" aria-label="${esc(t("targetHeadcount"))}">
                        </span>
                        ${canRemove ? `
                          <button type="button" class="icon-btn-subtle" data-action="ed-remove-shift" data-shift-idx="${sIdx}" aria-label="${esc(t("removeShift"))}">
                            ${ICONS.close}
                          </button>
                        ` : ""}
                      </div>
                    `;
                  }).join("")}
                  <button type="button" class="hig-form-row hig-add-row" data-action="ed-add-shift">
                    ${ICONS.plus}
                    <span>${esc(t("addShift"))}</span>
                  </button>
                </div>
              </section>
            `}

            <section class="ed-section">
              <div class="section-eyebrow">${esc(t("documentsLinks"))}</div>
              <div class="choice-group" role="group" aria-label="${esc(t("documentsLinks"))}">
                <button type="button" class="choice-chip ${mods.script ? "active" : ""}" data-action="ed-toggle-module" data-mod="script" aria-pressed="${Boolean(mods.script)}">
                  ${ICONS.list}
                  <span>${esc(t("script"))}</span>
                </button>
                <button type="button" class="choice-chip ${mods.awardees ? "active" : ""}" data-action="ed-toggle-module" data-mod="awardees" aria-pressed="${Boolean(mods.awardees)}">
                  ${ICONS.star}
                  <span>${esc(t("awardeeList"))}</span>
                </button>
                <button type="button" class="choice-chip ${mods.guests ? "active" : ""}" data-action="ed-toggle-module" data-mod="guests" aria-pressed="${Boolean(mods.guests)}">
                  ${ICONS.card}
                  <span>${esc(t("guestList"))}</span>
                </button>
              </div>

              <input id="ed-mat-file-input" type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg" hidden>
              ${materials.length ? `
                <div class="hig-form-group" id="ed-materials-group" data-mat-drop-target="editor">
                  ${materials.map((mat, mIdx) => (mat.kind === "file" ? `
                    <div class="hig-form-row hig-file-row">
                      <span class="hig-file-badge" aria-hidden="true">${ICONS.doc}</span>
                      <input class="hig-row-input" type="text" value="${esc(mat.title || mat.fileName || "")}" data-ed-mat-idx="${mIdx}" data-ed-mat-field="title" placeholder="${esc(t("linkName"))}" aria-label="${esc(t("linkName"))}">
                      ${mat.fileSize ? `<span class="hig-file-meta">${esc(formatFileSizeBytes(mat.fileSize))}</span>` : ""}
                      <button type="button" class="icon-btn-subtle" data-action="ed-remove-material" data-mat-idx="${mIdx}" aria-label="${esc(t("removeLink"))}">
                        ${ICONS.close}
                      </button>
                    </div>
                  ` : `
                    <div class="hig-form-row hig-link-row">
                      <input class="hig-row-input" type="text" value="${esc(mat.title || "")}" data-ed-mat-idx="${mIdx}" data-ed-mat-field="title" placeholder="${esc(t("linkName"))}" aria-label="${esc(t("linkName"))}">
                      <input class="hig-row-input is-url" type="url" value="${esc(mat.url || "")}" data-ed-mat-idx="${mIdx}" data-ed-mat-field="url" placeholder="${esc(t("linkUrl"))}" aria-label="${esc(t("linkUrl"))}">
                      <button type="button" class="icon-btn-subtle" data-action="ed-remove-material" data-mat-idx="${mIdx}" aria-label="${esc(t("removeLink"))}">
                        ${ICONS.close}
                      </button>
                    </div>
                  `)).join("")}
                  <div class="hig-form-row hig-materials-actions">
                    <button type="button" class="hig-mat-action-btn" data-action="ed-pick-mat-file">
                      ${ICONS.clip}<span>${esc(t("uploadFileBtn"))}</span>
                    </button>
                    <button type="button" class="hig-mat-action-btn" data-action="ed-add-material">
                      ${ICONS.link}<span>${esc(t("addCloudLinkBtn"))}</span>
                    </button>
                  </div>
                </div>
              ` : `
                <div class="hig-materials-actions is-standalone" id="ed-materials-group" data-mat-drop-target="editor">
                  <button type="button" class="hig-mat-action-btn" data-action="ed-pick-mat-file">
                    ${ICONS.clip}<span>${esc(t("uploadFileBtn"))}</span>
                  </button>
                  <button type="button" class="hig-mat-action-btn" data-action="ed-add-material">
                    ${ICONS.link}<span>${esc(t("addCloudLinkBtn"))}</span>
                  </button>
                </div>
              `}
            </section>

            ${!ed.isNew ? `
              <div class="ed-delete-wrap">
                <button type="button" class="danger-link" data-action="confirm-delete-current-event">
                  ${ICONS.trash}<span>${esc(t("deleteEvent"))}</span>
                </button>
              </div>
            ` : ""}
          </div>
        </div>
      </div>
    `;
  }

  // ===== SCREEN 5: NOTICES (CANCEL | EDIT NOTICE DETAILS | DONE) =====

  function renderNoticesScreen(ev) {
    const isEditing = state.editMode === "notices" && state.draft;
    const nf = isEditing ? state.draft.noticeFields : (ev.noticeFields || { time: ev.assembly, venue: ev.venue, contact: ev.lead });
    const reminder = getLatestReminder(ev.category);

    const coLeadMsg = [
      `【${cleanEventTitle(ev)}｜隊長通知】`,
      `日期：${ev.date}`,
      `集合：${nf.time}（${nf.venue}）`,
      `對接老師：${eventTeachersList(ev).join(" / ")}`,
      `上次提醒：${reminder ? reminder.fix : "核對集合時間、地點及聯絡人"}`,
      `請於今日 21:00 前確認當值名單並轉發組員通知。`
    ].join("\n");

    const memberMsg = [
      `【${cleanEventTitle(ev)}｜當值通知】`,
      `集合：${ev.date} ${nf.time} 於 ${nf.venue}（聯絡：${nf.contact}）`,
      `請開啟 Event Centre 查看個人卡；如需請假請於 48 小時前報備。`
    ].join("\n");

    if (isEditing) {
      return `
        ${renderPageBar({
          leftHtml: renderCancelAction("cancel-edit"),
          centerTitle: t("editNoticeDetails"),
          rightHtml: renderDoneButton("save-notices", t("done")),
          isEdit: true
        })}

        <div class="page-scroll">
          <div class="page-inner edit-inner">
            <div class="edit-context-caption">${esc(eventDetailHeading(ev))}</div>

            <div class="field-stack">
              <div class="icon-input-wrap">
                ${ICONS.clock}
                <input class="field-input" type="text" value="${esc(nf.time)}" data-draft-notice="time" placeholder="${esc(t("assemblyTime"))}" aria-label="${esc(t("assemblyTime"))}">
              </div>
              <div class="icon-input-wrap">
                ${ICONS.pin}
                <input class="field-input" type="text" value="${esc(nf.venue)}" data-draft-notice="venue" placeholder="${esc(t("venue"))}" aria-label="${esc(t("venue"))}">
              </div>
              <div class="icon-input-wrap">
                ${ICONS.people}
                <input class="field-input" type="text" value="${esc(nf.contact)}" data-draft-notice="contact" placeholder="${esc(t("onSiteContact"))}" aria-label="${esc(t("onSiteContact"))}">
              </div>
            </div>
          </div>
        </div>
      `;
    }

    const bEv = getBackendEvent(ev.id);
    const staleNotice = Boolean(bEv && bEv.notice && bEv.notice.stale);
    const autoContact = (bEv && bEv.notice && bEv.notice.onSiteContactId) ? getMember(bEv.notice.onSiteContactId) : null;
    const whoStr = autoContact ? (I18N && I18N.resolveLocale() === "zh-HK" ? `為 ${autoContact.name}` : ` to ${autoContact.name}`) : "";

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="event"`),
        centerTitle: t("notices"),
        rightHtml: canSeeNotices() ? renderEditPill("start-edit-notices", t("edit")) : ""
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("notices"))}</h1>
            <div class="page-subtitle">${esc(eventDetailHeading(ev))}</div>
          </div>

          ${staleNotice ? `
            <div class="whisper-cue">${esc(t("noticeStaleCue", { who: whoStr }))}</div>
          ` : ""}

          <section class="section-block">
            <div class="section-head centered">
              <h2 class="section-heading">${esc(t("teamLeadsNotice"))}</h2>
              <button type="button" class="text-link" data-action="copy-raw" data-label="${esc(t("teamLeadsNotice"))}" data-text="${esc(coLeadMsg)}">${ICONS.copy}<span>${esc(t("copy"))}</span></button>
            </div>
            <div class="message-pre">${esc(coLeadMsg)}</div>
          </section>

          <section class="section-block">
            <div class="section-head centered">
              <h2 class="section-heading">${esc(t("membersNotice"))}</h2>
              <button type="button" class="text-link" data-action="copy-raw" data-label="${esc(t("membersNotice"))}" data-text="${esc(memberMsg)}">${ICONS.copy}<span>${esc(t("copy"))}</span></button>
            </div>
            <div class="message-pre">${esc(memberMsg)}</div>
          </section>
        </div>
      </div>
    `;
  }

  // ===== SCREEN 6: PEOPLE DIRECTORY & EDIT MEMBERS (v2.7: LIQUID GLASS FILTER, DYNAMIC KPI, TEAM LEAD/DEPUTY, STRUCTURED TEACHER ADD, ECLASS CSV ROLLOVER) =====

  const SAMPLE_ECLASS_CSV = [
    "member_list_of_Courtesy_Ambassadors,,,",
    "ClassName,ClassNumber,StudentName",
    "1A,5,張子軒",
    "2B,12,林思穎",
    "3A,3,陳樂怡",
    "4C,8,何俊宇",
    "5B,19,黃凱晴",
    "--,--,--"
  ].join("\n");

  function parseEclassCsv(rawText) {
    const lines = String(rawText || "").replace(/^\uFEFF/, "").split(/\r?\n/);
    const out = [];
    const seen = new Set();
    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      if (/^member_list_of_/i.test(line)) return;
      const cols = line.split(/[,，\t]+/).map((c) => c.trim().replace(/^["']|["']$/g, ""));
      if (cols.length < 3) return;
      const clsRaw = cols[0].toUpperCase();
      const numRaw = cols[1];
      const nameRaw = cols.slice(2).join(" ").trim();
      if (!clsRaw || clsRaw === "--" || /^CLASSNAME$/i.test(clsRaw)) return;
      if (!/^[1-6][A-Z]$/.test(clsRaw)) return;
      const numDigits = String(numRaw || "").replace(/\D/g, "");
      if (!numDigits || numRaw === "--") return;
      if (!nameRaw || nameRaw === "--") return;
      const noNum = Number(numDigits);
      if (!noNum || noNum < 1 || noNum > 60) return;
      const id = `${clsRaw}${String(noNum).padStart(2, "0")}`;
      if (seen.has(id)) return;
      seen.add(id);
      out.push({
        id,
        cls: clsRaw,
        no: noNum,
        name: nameRaw,
        team: "",
        role: "組員",
        adminRole: "Member",
        attendanceCount: 0,
        campusTour: false,
        growthLogged: false,
        ledEvent: false
      });
    });
    return out;
  }

  function formatTeacherDisplayName(rawName, position = "teacher") {
    const name = String(rawName || "").trim();
    if (!name) return "";
    if (/(?:副校長|校長|老師)$/.test(name)) return name;
    const suffixMap = { teacher: "老師", vp: "副校長", principal: "校長" };
    const suffix = suffixMap[position] || "老師";
    const hasCjk = /[\u4e00-\u9fff]/.test(name);
    return hasCjk ? `${name}${suffix}` : `${name} ${suffix}`;
  }

  function getMemberPositionKey(m) {
    if (!m) return "member";
    if (m.team === "主席") return "chair";
    if (m.role === "正隊長") return "teamlead";
    if (m.role === "副隊長" || isStudentGroupLead(m)) return "deputy";
    return "member";
  }

  function getMemberRoleDisplay(m) {
    const key = getMemberPositionKey(m);
    if (key === "chair") return t("memberRoleChair");
    if (key === "teamlead") return t("teamLead");
    if (key === "deputy") return t("deputyLead");
    return t("memberRoleMember");
  }

  function renderPeopleFilterPopover() {
    const cur = state.teamFilter || "AllPeople";
    const teamNames = ["主席", ...TEAMS.map((tm) => tm.name)];
    const renderItem = (val, label) => {
      const isCur = cur === val;
      return `
        <button type="button" class="menu-item ${isCur ? "active" : ""}" data-action="set-people-filter" data-filter="${esc(val)}">
          <span>${esc(label)}</span>
          ${isCur ? ICONS.check : ""}
        </button>
      `;
    };
    return `
      <div id="people-filter-popover" class="float-popover" popover data-anchor-align="end">
        <div class="menu-section-label">${esc(t("filterSectionOverview"))}</div>
        ${renderItem("AllPeople", t("allPeople"))}
        ${renderItem("Students", t("students"))}
        ${renderItem("Leadership", t("leadership"))}
        ${renderItem("ElectionEligible", t("electionEligible"))}
        <div class="menu-section-label">${esc(t("filterSectionTeams"))}</div>
        ${teamNames.map((tn) => renderItem(tn, tn)).join("")}
        <div class="menu-section-label">${esc(t("filterSectionTeachers"))}</div>
        ${renderItem("CaTeachers", t("caTeachers"))}
        ${renderItem("HostTeachers", t("hostTeachers"))}
      </div>
    `;
  }

  function renderMembersScreen() {
    const isEditing = state.editMode === "members" && state.draft;

    if (isEditing) {
      const teamNames = ["主席", ...TEAMS.map((tm) => tm.name)];
      const draftMembers = state.draft.members || [];
      const draftToPlace = state.draft.toPlaceStudents || [];
      const draftTeachers = state.draft.teachers || [];
      const draftCaTeachers = draftTeachers.filter((tch) => isInternalCaTeacher(tch));
      const draftHostTeachers = draftTeachers.filter((tch) => !isInternalCaTeacher(tch));
      const newStu = state.draft.newStudent || { id: "", name: "", team: TEAMS[0].name, rank: "member" };
      const newTch = state.draft.newTeacher || { code: "", name: "", position: "teacher", kind: "ca" };
      const filterQ = state.memberSearch.trim().toLowerCase();
      const shownDraftMembers = draftMembers.filter((m) => !filterQ || `${m.id} ${m.name} ${m.team} ${m.role}`.toLowerCase().includes(filterQ));

      return `
        ${renderPageBar({
          leftHtml: renderCancelAction("cancel-edit"),
          centerTitle: t("editMembers"),
          rightHtml: renderDoneButton("save-members", t("done")),
          isEdit: true
        })}

        <div class="page-scroll">
          <div class="page-inner edit-inner">
            <div class="row-controls" style="justify-content:space-between;flex-wrap:wrap;">
              <button type="button" class="ed-flat-add-btn" data-action="open-csv-import">
                ${ICONS.sheet}<span>${esc(t("importCsv"))}</span>
              </button>
            </div>

            ${draftToPlace.length ? `
              <section class="to-place-card" aria-label="${esc(t("toPlace"))}">
                <div>
                  <div class="section-eyebrow">${esc(t("toPlace"))}${showCount(draftToPlace.length) ? ` (${draftToPlace.length})` : ""}</div>
                  <div class="row-sub">${esc(t("toPlaceHint"))}</div>
                </div>
                <div class="field-stack" style="gap:8px;">
                  ${draftToPlace.map((m) => {
                    const rankKey = m.pendingRank || "member";
                    const rankLbl = rankKey === "chair" ? t("memberRoleChair") : (rankKey === "teamlead" ? t("teamLead") : (rankKey === "deputy" ? t("deputyLead") : t("memberRoleMember")));
                    return `
                    <div class="ed-member-row">
                      <div class="row-lead">
                        ${renderAvatar("student", m.id, "sm", { overrideName: m.name })}
                        <div class="row-stack">
                          <span class="row-name">${esc(m.name)}</span>
                          <span class="row-sub">${esc(m.id)}</span>
                        </div>
                      </div>
                      <button type="button" class="member-picker-trigger" data-action="open-member-picker" data-picker-kind="toplace-team" data-member-id="${esc(m.id)}" aria-label="${esc(t("teamLabel"))}">
                        <span class="member-picker-label">${esc(t("chooseTeam"))}</span>
                        ${ICONS.chevronUpDown}
                      </button>
                      <button type="button" class="member-picker-trigger" data-action="open-member-picker" data-picker-kind="toplace-rank" data-member-id="${esc(m.id)}" aria-label="${esc(t("rankLabel"))}">
                        <span class="member-picker-label">${esc(rankLbl)}</span>
                        ${ICONS.chevronUpDown}
                      </button>
                      <button type="button" class="shift-remove-btn" data-action="draft-remove-toplace" data-member-id="${esc(m.id)}" aria-label="${esc(`${t("remove")} ${m.name}`)}">
                        ${ICONS.close}
                      </button>
                    </div>
                  `;
                  }).join("")}
                </div>
              </section>
            ` : ""}

            <section class="ed-section">
              <div class="section-eyebrow">${esc(t("caTeachers"))}</div>
              <div class="ed-teacher-list">
                ${draftCaTeachers.map((tch) => `
                  <button type="button" class="ed-teacher-pill internal" data-action="draft-remove-ca-teacher" data-code="${esc(tch.code)}" aria-label="${esc(`${t("remove")} ${tch.code}`)}">
                    <span>${esc(`${tch.code} ${formatTeacherLabel(tch)}`)}</span>
                    ${draftCaTeachers.length > 1 ? ICONS.close : ""}
                  </button>
                `).join("")}
              </div>
              ${draftHostTeachers.length ? `
                <div class="section-eyebrow" style="margin-block-start:4px;">${esc(t("hostTeachers"))}</div>
                <div class="ed-teacher-list">
                  ${draftHostTeachers.map((tch) => `
                    <button type="button" class="ed-teacher-pill external" data-action="draft-remove-host-teacher" data-code="${esc(tch.code)}" aria-label="${esc(`${t("remove")} ${tch.code}`)}">
                      <span>${esc(`${tch.code} ${formatTeacherLabel(tch)}`)}</span>
                      ${ICONS.close}
                    </button>
                  `).join("")}
                </div>
              ` : ""}
              <div class="ed-teacher-add-grid">
                <input class="field-input" type="text" value="${esc(newTch.code)}" data-draft-new-teacher="code" placeholder="${esc(t("teacherCodePh"))}" aria-label="${esc(t("teacherCodePh"))}">
                <input class="field-input" type="text" value="${esc(newTch.name)}" data-draft-new-teacher="name" placeholder="${esc(t("teacherNamePh"))}" aria-label="${esc(t("teacherNamePh"))}">
                <button type="button" class="member-picker-trigger" data-action="open-member-picker" data-picker-kind="new-teacher-position" aria-label="${esc(t("teacherPosition"))}">
                  <span class="member-picker-label">${esc(newTch.position === "principal" ? t("posPrincipal") : (newTch.position === "vp" ? t("posVP") : t("posTeacher")))}</span>
                  ${ICONS.chevronUpDown}
                </button>
              </div>
              <div class="ed-teacher-add-bar">
                <div class="segmented" role="radiogroup" aria-label="${esc(t("teachers"))}">
                  <button type="button" role="radio" aria-checked="${newTch.kind === "ca"}" class="seg-item ${newTch.kind === "ca" ? "active" : ""}" data-action="draft-set-teacher-kind" data-kind="ca">${esc(t("caTeacherTag"))}</button>
                  <button type="button" role="radio" aria-checked="${newTch.kind === "host"}" class="seg-item ${newTch.kind === "host" ? "active" : ""}" data-action="draft-set-teacher-kind" data-kind="host">${esc(t("hostTeacherTag"))}</button>
                </div>
                <button type="button" class="cta-secondary" data-action="draft-add-ca-teacher">${esc(t("add"))}</button>
              </div>
            </section>

            <section class="ed-section">
              <div class="section-eyebrow">${esc(t("addStudentMember"))}</div>
              <div class="ed-student-add-stack">
                <div class="ed-student-inputs-row">
                  <input class="field-input" type="text" value="${esc(newStu.id)}" data-draft-new-student="id" placeholder="${esc(t("studentCodePh"))}" aria-label="${esc(t("studentCodePh"))}">
                  <input class="field-input" type="text" value="${esc(newStu.name)}" data-draft-new-student="name" placeholder="${esc(t("studentNamePh"))}" aria-label="${esc(t("studentNamePh"))}">
                </div>
                <div class="ed-student-controls-row">
                  <button type="button" class="member-picker-trigger" data-action="open-member-picker" data-picker-kind="new-student-team" aria-label="${esc(t("teamLabel"))}">
                    <span class="member-picker-label">${esc(formatTeamLabel(newStu.team || TEAMS[0].name))}</span>
                    ${ICONS.chevronUpDown}
                  </button>
                  <button type="button" class="member-picker-trigger" data-action="open-member-picker" data-picker-kind="new-student-rank" aria-label="${esc(t("rankLabel"))}" ${newStu.team === "主席" ? "disabled" : ""}>
                    <span class="member-picker-label">${esc(newStu.team === "主席" ? t("memberRoleChair") : (newStu.rank === "teamlead" ? t("teamLead") : (newStu.rank === "deputy" ? t("deputyLead") : t("memberRoleMember"))))}</span>
                    ${ICONS.chevronUpDown}
                  </button>
                  <button type="button" class="cta-secondary" data-action="draft-add-student">${esc(t("add"))}</button>
                </div>
              </div>
            </section>

            <section class="ed-section">
              <div class="section-head centered">
                <span class="section-eyebrow">${esc(t("studentRoster"))}${showCount(shownDraftMembers.length) ? ` (${shownDraftMembers.length})` : ""}</span>
              </div>
              <div class="field-stack" style="gap:8px;">
                ${shownDraftMembers.slice(0, 100).map((m) => {
                  const isChair = m.team === "主席";
                  const rankVal = getMemberPositionKey(m);
                  const rankLbl = isChair ? t("memberRoleChair") : (rankVal === "teamlead" ? t("teamLead") : (rankVal === "deputy" ? t("deputyLead") : (rankVal === "chair" ? t("memberRoleChair") : t("memberRoleMember"))));
                  return `
                    <div class="ed-member-row">
                      <div class="row-lead">
                        ${renderAvatar("student", m.id, "sm", { memberObj: m })}
                        <div class="row-stack">
                          <span class="row-name">${esc(m.name)}</span>
                          <span class="row-sub">${esc(m.id)}</span>
                        </div>
                      </div>
                      <button type="button" class="member-picker-trigger" data-action="open-member-picker" data-picker-kind="member-team" data-member-id="${esc(m.id)}" aria-label="${esc(t("teamLabel"))}">
                        <span class="member-picker-label">${esc(formatTeamLabel(m.team))}</span>
                        ${ICONS.chevronUpDown}
                      </button>
                      <button type="button" class="member-picker-trigger" data-action="open-member-picker" data-picker-kind="member-rank" data-member-id="${esc(m.id)}" aria-label="${esc(t("rankLabel"))}" ${isChair ? "disabled" : ""}>
                        <span class="member-picker-label">${esc(rankLbl)}</span>
                        ${ICONS.chevronUpDown}
                      </button>
                      <button type="button" class="shift-remove-btn" data-action="draft-remove-student" data-member-id="${esc(m.id)}" aria-label="${esc(`${t("remove")} ${m.name}`)}">
                        ${ICONS.close}
                      </button>
                    </div>
                  `;
                }).join("")}
              </div>
            </section>
          </div>
        </div>
      `;
    }

    const kpi = computeKpis();
    const q = state.memberSearch.trim();
    const coLeadOwnTeam = isCoLead() ? getCoLeadTeamName() : "";
    const activeFilter = coLeadOwnTeam || state.teamFilter || "AllPeople";
    const sf = state.memberFilters || defaultSmartFilters();
    const activeSmartCount = countActiveSmartFilters(sf, false);

    const teamOrder = ["主席", ...TEAMS.map((tm) => tm.name)];
    const sortStudents = (arr) => {
      if (sf.sort && sf.sort !== "default") return sortSmartMembers(arr, sf.sort);
      return arr.slice().sort((a, b) => {
        const ta = teamOrder.indexOf(a.team);
        const tb = teamOrder.indexOf(b.team);
        if (ta !== tb) return (ta < 0 ? 99 : ta) - (tb < 0 ? 99 : tb);
        return compareMembersByRole(a, b);
      });
    };

    const matchStudent = (m) => matchesSmartMemberFilters(m, sf, q, false);
    const qLower = q.toLowerCase();
    const matchTeacher = (tch) => !qLower || `${tch.code} ${tch.name} ${tch.englishName || ""} ${tch.department || ""}`.toLowerCase().includes(qLower);

    const allStudents = sortStudents(state.members.filter(matchStudent));
    const caTeachers = state.teachers.filter((tch) => isInternalCaTeacher(tch) && matchTeacher(tch));
    const hostTeachers = state.teachers.filter((tch) => !isInternalCaTeacher(tch) && matchTeacher(tch));

    const renderStudentRow = (m, showSub = true) => {
      const roleSub = formatMemberCompactMeta(m);
      return `
        <button type="button" class="nav-row" data-action="inspect-person" data-person-kind="student" data-person-id="${esc(m.id)}">
          <span class="nav-row-lead">
            ${renderAvatar("student", m.id, "sm")}
            <span class="row-stack">
              <span class="nav-title">${esc(m.name)}</span>
              ${showSub ? `<span class="row-sub">${esc(roleSub)}</span>` : ""}
            </span>
          </span>
          <span class="nav-trailing">${ICONS.chevronRight}</span>
        </button>
      `;
    };

    const renderTeacherRow = (tch) => `
      <button type="button" class="nav-row" data-action="inspect-person" data-person-kind="teacher" data-person-id="${esc(tch.code)}">
        <span class="nav-row-lead">
          ${renderAvatar("teacher", tch.code, "sm")}
          <span class="row-stack">
            <span class="nav-title">${esc(displayTeacherName(tch))}</span>
            <span class="row-sub">${esc(tch.code)}</span>
          </span>
        </span>
        <span class="nav-trailing">${ICONS.chevronRight}</span>
      </button>
    `;

    const copyScope = coLeadOwnTeam || (activeFilter === "CaTeachers" || activeFilter === "HostTeachers" ? "AllPeople" : activeFilter);

    // #5 Strict Canonical Order: [Copy] · [Export popover] · [Edit]
    const rightHtml = `
      ${!isMember() ? renderInstantCopyCircle(copyScope, "members") : ""}
      ${(canManageEvents() || isCoLead()) ? renderExportPopoverTrigger(t("exportMenu")) : ""}
      ${canManageEvents() ? renderEditPill("start-edit-members", t("edit")) : ""}
    `;

    const smartFilterBtnHtml = `
      <button type="button" class="filter-icon-btn ${activeSmartCount ? "has-active" : ""}" data-action="open-smart-filter" data-filter-scope="members" data-popover-align="end" aria-label="${esc(t("filterMembers"))}" title="${esc(t("filterMembers"))}">
        ${ICONS.sliders}
        ${activeSmartCount ? `<span class="filter-active-dot" aria-hidden="true">${activeSmartCount}</span>` : ""}
      </button>
    `;
    const filterTriggerHtml = !coLeadOwnTeam ? `
      <div class="filter-controls-pair">
        ${activeFilter !== "CaTeachers" && activeFilter !== "HostTeachers" ? smartFilterBtnHtml : ""}
        <button type="button" class="filter-trigger-pill" popovertarget="people-filter-popover" data-popover-align="end" aria-label="${esc(t("teamLabel"))}">
          <span>${esc(I18N ? I18N.fmtFilterLabel(activeFilter) : activeFilter)}</span>
          ${ICONS.chevronUpDown}
        </button>
      </div>
    ` : smartFilterBtnHtml;
    const activeTokensHtml = (activeFilter !== "CaTeachers" && activeFilter !== "HostTeachers")
      ? renderActiveSmartFilterTokens(sf, "members", false)
      : "";

    let directorySectionsHtml = "";
    if (!coLeadOwnTeam && (activeFilter === "AllPeople" || activeFilter === "All")) {
      directorySectionsHtml = `
        <section class="section-block">
          <div class="section-head centered">
            <span class="section-eyebrow">${esc(showCount(allStudents.length) ? t("countMembers", { n: allStudents.length }) : t("students"))}</span>
            ${filterTriggerHtml}
          </div>
          ${activeTokensHtml}
          <div class="editorial-list">
            ${allStudents.length ? allStudents.map((m) => renderStudentRow(m, true)).join("") : `<div class="row-sub">${esc(t("noMatchingMembers"))}</div>`}
          </div>
        </section>

        ${caTeachers.length ? `
          <section class="section-block">
            <div class="section-head centered">
              <span class="section-eyebrow">${esc(showCount(caTeachers.length) ? `${t("caTeachers")} (${caTeachers.length})` : t("caTeachers"))}</span>
            </div>
            <div class="editorial-list">
              ${caTeachers.map(renderTeacherRow).join("")}
            </div>
          </section>
        ` : ""}

        ${hostTeachers.length ? `
          <section class="section-block">
            <div class="section-head centered">
              <span class="section-eyebrow">${esc(showCount(hostTeachers.length) ? `${t("hostTeachers")} (${hostTeachers.length})` : t("hostTeachers"))}</span>
            </div>
            <div class="editorial-list">
              ${hostTeachers.map(renderTeacherRow).join("")}
            </div>
          </section>
        ` : ""}
      `;
    } else if (!coLeadOwnTeam && (activeFilter === "CaTeachers" || activeFilter === "Teachers")) {
      directorySectionsHtml = `
        <section class="section-block">
          <div class="section-head centered">
            <span class="section-eyebrow">${esc(showCount(caTeachers.length) ? t("countTeachers", { n: caTeachers.length }) : t("caTeachers"))}</span>
            ${filterTriggerHtml}
          </div>
          <div class="editorial-list">
            ${caTeachers.length ? caTeachers.map(renderTeacherRow).join("") : `<div class="row-sub">${esc(t("noMatchingTeachers"))}</div>`}
          </div>
        </section>
      `;
    } else if (!coLeadOwnTeam && activeFilter === "HostTeachers") {
      directorySectionsHtml = `
        <section class="section-block">
          <div class="section-head centered">
            <span class="section-eyebrow">${esc(showCount(hostTeachers.length) ? t("countTeachers", { n: hostTeachers.length }) : t("hostTeachers"))}</span>
            ${filterTriggerHtml}
          </div>
          <div class="editorial-list">
            ${hostTeachers.length ? hostTeachers.map(renderTeacherRow).join("") : `<div class="row-sub">${esc(t("noMatchingTeachers"))}</div>`}
          </div>
        </section>
      `;
    } else if (activeFilter === "ElectionEligible") {
      const chairPool = allStudents.filter((m) => isChairElectionEligible(m));
      const leadOnlyPool = allStudents.filter((m) => isLeadElectionEligible(m) && !isChairElectionEligible(m));
      directorySectionsHtml = `
        <section class="section-block">
          <div class="section-head centered">
            <span class="section-eyebrow">${esc(t("chairEligibleShort"))}</span>
            ${filterTriggerHtml}
          </div>
          ${activeTokensHtml}
          <div class="editorial-list">
            ${chairPool.length ? chairPool.map((m) => renderStudentRow(m, true)).join("") : `<div class="row-sub">${esc(t("noChairEligibleYet"))}</div>`}
          </div>
        </section>
        <section class="section-block">
          <div class="section-head centered">
            <span class="section-eyebrow">${esc(t("leadEligibleShort"))}</span>
          </div>
          <div class="editorial-list">
            ${leadOnlyPool.length ? leadOnlyPool.map((m) => renderStudentRow(m, true)).join("") : `<div class="row-sub">${esc(t("noLeadEligibleYet"))}</div>`}
          </div>
        </section>
      `;
    } else {
      const filteredStudents = allStudents.filter((m) => {
        if (activeFilter === "Students") return true;
        if (activeFilter === "Leadership") return m.team === "主席" || isStudentGroupLead(m);
        return m.team === activeFilter;
      });
      const isSpecificTeam = !["Students", "Leadership"].includes(activeFilter);
      const eyebrowTitle = showCount(filteredStudents.length)
        ? t("countMembers", { n: filteredStudents.length })
        : (I18N ? I18N.fmtFilterLabel(activeFilter) : activeFilter);
      directorySectionsHtml = `
        <section class="section-block">
          <div class="section-head centered">
            <span class="section-eyebrow">${esc(eyebrowTitle)}</span>
            ${filterTriggerHtml}
          </div>
          ${activeTokensHtml}
          <div class="editorial-list">
            ${filteredStudents.length ? filteredStudents.map((m) => renderStudentRow(m, !isSpecificTeam || getMemberPositionKey(m) !== "member")).join("") : `<div class="row-sub">${esc(t("noMatchingMembers"))}</div>`}
          </div>
        </section>
      `;
    }

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="${isDesktop() ? "event" : "home"}"`),
        centerTitle: t("people"),
        rightHtml
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("people"))}</h1>
            <div class="page-subtitle">${esc(canViewKpis() ? t("membersSubtitleKpi") : (coLeadOwnTeam || t("membersSubtitlePlain")))}</div>
          </div>

          ${canViewKpis() ? `
            <section class="kpi-row" aria-label="${esc(t("membersSubtitleKpi"))}">
              <button type="button" class="kpi-tile" data-action="open-kpi-breakdown" data-kpi="recognitions">
                <span class="field-label">${esc(t("kpiRecognitions"))}</span>
                <span class="kpi-num">${kpi.praiseTotal}</span>
                <span class="row-sub">${esc(t("kpiOfEvents", { a: kpi.praisedEvents, b: kpi.totalEvents }))}</span>
                <div class="kpi-bar"><div class="kpi-fill" style="inline-size:${Math.min(100, Math.round((kpi.praisedEvents / kpi.totalEvents) * 100))}%"></div></div>
              </button>
              <button type="button" class="kpi-tile" data-action="open-kpi-breakdown" data-kpi="tour">
                <span class="field-label">${esc(t("kpiCampusTour"))}</span>
                <span class="kpi-num">${kpi.tourPct}%</span>
                <span class="row-sub">${esc(t("kpiOfStudents", { a: kpi.tourCount, b: kpi.totalStudents }))}</span>
                <div class="kpi-bar"><div class="kpi-fill" style="inline-size:${kpi.tourPct}%"></div></div>
              </button>
              <button type="button" class="kpi-tile" data-action="open-kpi-breakdown" data-kpi="skills">
                <span class="field-label">${esc(t("kpiSkillsLogged"))}</span>
                <span class="kpi-num">${kpi.growthPct}%</span>
                <span class="row-sub">${esc(t("kpiOfStudents", { a: kpi.growthCount, b: kpi.totalStudents }))}</span>
                <div class="kpi-bar"><div class="kpi-fill" style="inline-size:${kpi.growthPct}%"></div></div>
              </button>
              <button type="button" class="kpi-tile" data-action="open-kpi-breakdown" data-kpi="officers">
                <span class="field-label">${esc(t("kpiOfficersLed"))}</span>
                <span class="kpi-num">${kpi.ledEventsCount}/${kpi.totalEvents}</span>
                <span class="row-sub">${kpi.ledEventsPct}%</span>
                <div class="kpi-bar"><div class="kpi-fill" style="inline-size:${kpi.ledEventsPct}%"></div></div>
              </button>
            </section>
          ` : ""}

          ${directorySectionsHtml}
        </div>
      </div>

      <div class="bottom-dock">
        <div class="bottom-dock-inner search-dock">
          <label class="glass-search">
            ${ICONS.search}
            <input id="member-search-input" type="search" value="${esc(state.memberSearch)}" placeholder="${esc(t("searchMembers"))}">
          </label>
        </div>
      </div>
    `;
  }

  // ===== SCREEN 7: VISUAL-FIRST HELP GALLERY (#A12 — ZERO PROSE WALLS) =====

  function renderHelpMiniDiagram(diagram) {
    if (diagram === "duty-links") {
      return `
        <div class="mini-ui-row">
          <span class="mini-ui-group">
            <span class="mini-ui-dot real-a">陳</span>
            <span class="mini-ui-bar ink" style="inline-size:66px;"></span>
          </span>
          <span style="inline-size:14px;block-size:14px;color:var(--ca-caption);display:grid;place-items:center;">${ICONS.chevronRight}</span>
        </div>
        <div class="mini-ui-row">
          <span class="mini-ui-group">
            <span style="inline-size:14px;block-size:14px;color:var(--ca-secondary);display:grid;place-items:center;">${ICONS.link}</span>
            <span class="mini-ui-bar" style="inline-size:84px;"></span>
          </span>
          <span style="inline-size:14px;block-size:14px;color:var(--ca-caption);display:grid;place-items:center;">${ICONS.externalLink}</span>
        </div>
      `;
    }
    if (diagram === "cue-cards") {
      return `
        <div class="mini-ui-row" style="align-items:flex-start;">
          <span class="mini-ui-dot grey" style="inline-size:26px;block-size:26px;">${ICONS.download}</span>
          <div class="mini-ui-pop" style="flex:1;">
            <span>3×5 Cue Cards PDF</span>
            <span>A4 PDF</span>
            <span>Word (.docx)</span>
          </div>
        </div>
      `;
    }
    if (diagram === "switch-lang") {
      return `
        <div class="mini-ui-row">
          <span class="mini-ui-group" style="color:var(--ca-secondary);font-size:11px;font-weight:600;">
            ${ICONS.globe}
            <span>${esc(t("language"))}</span>
          </span>
        </div>
        <div class="mini-ui-seg">
          <span>${esc(t("langAuto"))}</span>
          <span class="on">EN</span>
          <span>繁中</span>
        </div>
      `;
    }
    if (diagram === "join-shift") {
      return `
        <div class="mini-ui-group">
          <span class="mini-ui-dot real-a">冼</span>
          <span class="mini-ui-dot real-b">李</span>
          <span class="mini-ui-dot grey"></span>
          <span class="mini-ui-dot grey"></span>
          <span class="mini-ui-dot grey"></span>
        </div>
        <div class="mini-ui-pill dark full">${esc(t("joinShift"))}</div>
      `;
    }
    if (diagram === "roll-call") {
      return `
        <div class="mini-ui-row">
          <span class="mini-ui-group">
            <span class="mini-ui-dot real-b">陳</span>
            <span class="mini-ui-bar ink" style="inline-size:48px;"></span>
          </span>
          <span class="mini-ui-group">
            <span class="mini-ui-dot" style="background:var(--ca-attended-wash);color:var(--ca-attended-text);">${ICONS.check}</span>
            <span class="mini-ui-dot grey">${ICONS.leave}</span>
            <span class="mini-ui-dot grey">${ICONS.close}</span>
          </span>
        </div>
        <div class="mini-ui-row">
          <span class="mini-ui-pill">${esc(t("delegate"))}</span>
          <span class="mini-ui-pill dark">${esc(t("confirm"))}</span>
        </div>
      `;
    }
    if (diagram === "assign-slots") {
      return `
        <div class="mini-ui-group">
          <span class="mini-ui-dot real-a">冼</span>
          <span class="mini-ui-dot real-c">莊</span>
          <span class="mini-ui-dot grey" style="background:var(--ca-accent-wash);color:var(--ca-accent-text);">${ICONS.plus}</span>
          <span class="mini-ui-dot grey"></span>
        </div>
        <div class="mini-ui-row">
          <span class="mini-ui-bar" style="inline-size:74px;"></span>
          <span class="mini-ui-pill dark">${esc(t("done"))}</span>
        </div>
      `;
    }
    if (diagram === "create-rotation") {
      return `
        <div class="mini-ui-row">
          <span class="mini-ui-pill" style="flex:1;justify-content:flex-start;color:var(--ca-caption);">${ICONS.search}</span>
          <span class="mini-ui-dot gold">${ICONS.plus}</span>
        </div>
        <div class="mini-ui-row">
          <span class="mini-ui-group">
            <span class="mini-ui-dot real-b">司</span>
            <span class="mini-ui-dot real-c">後</span>
            <span class="mini-ui-dot real-a">接</span>
          </span>
          <span class="mini-ui-pill gold">${ICONS.check}<span>${esc(t("fairRotation"))}</span></span>
        </div>
      `;
    }
    return `
      <div class="mini-ui-row">
        <span class="mini-ui-pill">.csv</span>
        <span style="inline-size:14px;block-size:14px;color:var(--ca-caption);display:grid;place-items:center;">${ICONS.arrowRight}</span>
        <span class="mini-ui-pill gold">${esc(t("toPlace"))}</span>
        <span style="inline-size:14px;block-size:14px;color:var(--ca-caption);display:grid;place-items:center;">${ICONS.arrowRight}</span>
        <span class="mini-ui-dot real-a">接</span>
      </div>
      <div class="mini-ui-row">
        <span class="mini-ui-bar" style="inline-size:42px;"></span>
        <span class="mini-ui-bar ink" style="inline-size:58px;"></span>
        <span class="mini-ui-bar gold" style="inline-size:34px;"></span>
      </div>
    `;
  }

  function renderHelpScreen() {
    const q = state.helpSearch.trim().toLowerCase();
    const allItems = I18N ? I18N.getHelpItems(state.persona) : [];
    const filtered = allItems.filter((it) => !q || `${it.title} ${it.keywords || ""}`.toLowerCase().includes(q));

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", `data-screen="${isDesktop() ? "event" : "home"}"`),
        centerTitle: t("help")
      })}

      <div class="page-scroll">
        <div class="page-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(t("help"))}</h1>
          </div>

          ${filtered.length ? `
            <div class="help-visual-grid">
              ${filtered.map((it) => `
                <article class="help-visual-card" data-help-card="${esc(it.id)}">
                  <div class="help-mini-stage" aria-hidden="true">
                    ${renderHelpMiniDiagram(it.diagram)}
                  </div>
                  <h2 class="help-visual-title">${esc(it.title)}</h2>
                </article>
              `).join("")}
            </div>
          ` : `<div class="row-sub">${esc(t("noResults"))}</div>`}
        </div>
      </div>

      <div class="bottom-dock">
        <div class="bottom-dock-inner search-dock">
          <label class="glass-search">
            ${ICONS.search}
            <input id="help-search-input" type="search" value="${esc(state.helpSearch)}" placeholder="${esc(t("searchHelp"))}">
          </label>
        </div>
      </div>
    `;
  }

  // ===== 3-BAND NATIVE <dialog> SHEETS =====

  function renderSheetShell({ headerHtml, bodyHtml, footerHtml = "", footerEnd = false }) {
    return `
      <div class="sheet-shell">
        <div class="sheet-header">${headerHtml}</div>
        <div class="sheet-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="sheet-footer ${footerEnd ? "end" : ""}">${footerHtml}</div>` : ""}
      </div>
    `;
  }

  function renderCredentialRow(targetCode, targetName = "") {
    const b = getBackend();
    if (!b) return "";
    const actorId = getCurrentActorId();
    if (!actorId || actorId === targetCode) return "";
    const perms = b.getCredentialPermissions(actorId, targetCode);
    if (!perms || (!perms.canCopy && !perms.canReset)) return "";
    const targetTeacher = getTeacher(targetCode);
    if (isTeacher() && targetTeacher && isInternalCaTeacher(targetTeacher)) return "";

    const rev = state.revealedCreds[targetCode];
    const isRevealed = Boolean(rev && rev.expiresAt > Date.now());
    const isCopied = state.copiedKey === `cred:${targetCode}`;
    const displayName = targetName || (targetTeacher ? targetTeacher.name : (getMember(targetCode)?.name || targetCode));
    return `
      <div class="field-stack" style="gap:8px;">
        <div class="cred-row" aria-label="${esc(t("accountPassword"))}">
          <span class="cred-lead">
            ${ICONS.key}
            ${isRevealed
              ? `<span class="cred-revealed">${esc(rev.password)}</span>`
              : `<span class="cred-mask">••••••••</span>`
            }
          </span>
          <span class="cred-actions">
            ${perms.canCopy ? `
              <button type="button" class="cred-icon-btn" data-action="cred-toggle-eye" data-target-code="${esc(targetCode)}" aria-label="${esc(isRevealed ? t("hidePassword") : t("showPassword"))}" title="${esc(isRevealed ? t("hidePassword") : t("showPassword"))}">
                ${isRevealed ? ICONS.eyeOff : ICONS.eye}
              </button>
              <button type="button" class="cred-icon-btn ${isCopied ? "copied" : ""}" data-action="cred-copy" data-target-code="${esc(targetCode)}" aria-label="${esc(t("copyCredentials"))}" title="${esc(t("copyCredentials"))}">
                ${isCopied ? ICONS.check : ICONS.copy}
              </button>
            ` : ""}
          </span>
        </div>
        ${perms.canReset ? `
          <button type="button" class="cred-reset-trigger" data-action="confirm-cred-reset" data-target-code="${esc(targetCode)}" data-target-name="${esc(displayName)}">
            ${ICONS.refresh}
            <span>${esc(t("resetPassword"))}</span>
          </button>
        ` : ""}
      </div>
    `;
  }

  function renderPersonOrgChip(kind, id, eventId = "") {
    if (kind === "teacher") {
      const tch = getTeacher(id) || SEED_TEACHERS_BY_CODE.get(id);
      const name = displayTeacherName(tch || id);
      return `
        <button type="button" class="person-org-chip" data-action="inspect-person" data-person-kind="teacher" data-person-id="${esc(id)}" data-event-context="${esc(eventId)}">
          ${renderAvatar("teacher", id, "sm", { fallbackName: name })}
          <span>${esc(name)}</span>
        </button>
      `;
    }
    const m = getMember(id) || SEED_MEMBERS_BY_ID.get(id);
    const name = m ? m.name : id;
    return `
      <button type="button" class="person-org-chip" data-action="inspect-person" data-person-kind="student" data-person-id="${esc(id)}" data-event-context="${esc(eventId)}">
        ${renderAvatar("student", id, "sm", { eventId, fallbackName: name })}
        <span>${esc(name)}</span>
      </button>
    `;
  }

  function getDialogStage(dialog) {
    if (!dialog) return null;
    return dialog.querySelector("#app-dialog-stage") || dialog;
  }

  function hideDialogNestedPopovers() {
    ["dialog-smart-filter-popover", "dialog-hig-select-popover"].forEach((id) => {
      const pop = document.getElementById(id);
      if (pop && pop.matches(":popover-open")) {
        try { pop.hidePopover(); } catch {}
      }
    });
  }

  function syncPickerScrollFade(listEl) {
    if (!listEl) return;
    const canUp = listEl.scrollTop > 4;
    const canDown = listEl.scrollTop + listEl.clientHeight < listEl.scrollHeight - 4;
    listEl.dataset.fadeTop = canUp ? "1" : "0";
    listEl.dataset.fadeBottom = canDown ? "1" : "0";
  }

  function bindPickerScrollFade(root) {
    if (!root) return;
    root.querySelectorAll(".picker-list").forEach((listEl) => {
      if (!listEl.dataset.boundFade) {
        listEl.dataset.boundFade = "1";
        listEl.addEventListener("scroll", () => syncPickerScrollFade(listEl), { passive: true });
      }
      syncPickerScrollFade(listEl);
      requestAnimationFrame(() => syncPickerScrollFade(listEl));
    });
  }

  function getUnifiedPickerState() {
    const modal = state.modal;
    if (!modal) return null;
    if (!((modal.type === "add-roster-member" && state.draft) || modal.type === "zone-people-picker")) return null;
    const isMulti = modal.type === "zone-people-picker";
    const d = modal.data || {};
    if (!d.filters) d.filters = defaultSmartFilters({ team: d.teamFilter || "All" });
    const flt = d.filters;
    const q = String(d.query || "").trim();
    let pool = state.members;
    let sheetTitle = t("selectZoneMembers");
    let sheetSub = modal.zoneTitle || "";
    const eventIdCtx = modal.eventId || "";
    if (!isMulti) {
      const team = state.draft.dutyTeams[modal.teamIdx];
      const canonicalTeam = displayTeamName(team.teamName, team.teamId);
      const existingIds = new Set(team.members.map((m) => m.id));
      pool = state.members.filter((m) => !existingIds.has(m.id));
      sheetTitle = t("addMember");
      sheetSub = canonicalTeam;
    }
    const filtered = sortSmartMembers(
      pool.filter((m) => matchesSmartMemberFilters(m, flt, q, true)),
      flt.sort || "default",
      eventIdCtx
    );
    const selSet = isMulti ? new Set(d.selectedIds || []) : new Set(d.memberId ? [d.memberId] : []);
    if (!isMulti && (!d.memberId || !filtered.some((m) => m.id === d.memberId))) {
      d.memberId = filtered.length ? filtered[0].id : "";
      selSet.clear();
      if (d.memberId) selSet.add(d.memberId);
    }
    return {
      modal,
      isMulti,
      d,
      flt,
      filtered,
      selSet,
      sheetTitle,
      sheetSub,
      eventIdCtx,
      activeCount: countActiveSmartFilters(flt, true),
      rowAction: isMulti ? "zpp-toggle-member" : "modal-pick-member",
      confirmAction: isMulti ? "zpp-save" : "modal-add-roster-member",
      confirmLabel: isMulti ? t("done") : t("addMember"),
      canConfirm: isMulti || Boolean(d.memberId)
    };
  }

  function renderUnifiedPickerRowsHtml(ctx) {
    if (!ctx.filtered.length) {
      return `<div class="row-sub" style="padding:12px 6px;">${esc(t("noMatchingStudents"))}</div>`;
    }
    return ctx.filtered.map((m) => {
      const isSel = ctx.selSet.has(m.id);
      return `
        <button type="button" role="option" aria-selected="${isSel}" class="picker-row ${isSel ? "selected" : ""}" data-action="${ctx.rowAction}" data-member-id="${esc(m.id)}">
          <span class="row-lead">
            ${renderAvatar("student", m.id, "sm", { eventId: ctx.eventIdCtx, fallbackName: m.name })}
            <span class="row-stack">
              <span class="row-name">${esc(`${m.id} ${m.name}`)}</span>
              <span class="row-sub">${esc(formatMemberCompactMeta(m))}</span>
            </span>
          </span>
          <span class="picker-check ${isSel ? "is-checked" : ""}" aria-hidden="true">${ICONS.check}</span>
        </button>
      `;
    }).join("");
  }

  function updateUnifiedPickerListInPlace() {
    const ctx = getUnifiedPickerState();
    const listEl = document.getElementById("unified-picker-list");
    if (!ctx || !listEl) {
      renderModal();
      return;
    }
    listEl.innerHTML = renderUnifiedPickerRowsHtml(ctx);
    listEl.scrollTop = 0;
    listEl.classList.remove("is-updating");
    void listEl.offsetWidth;
    listEl.classList.add("is-updating");
    syncPickerScrollFade(listEl);
    requestAnimationFrame(() => syncPickerScrollFade(listEl));

    const tokensHost = document.getElementById("unified-active-tokens");
    if (tokensHost) {
      tokensHost.innerHTML = renderActiveSmartFilterTokens(ctx.flt, "modal", true);
    }
    const filterBtn = document.querySelector(`[data-action="open-smart-filter"][data-filter-scope="modal"]`);
    if (filterBtn) {
      filterBtn.classList.toggle("has-active", ctx.activeCount > 0);
      let dot = filterBtn.querySelector(".filter-active-dot");
      if (ctx.activeCount > 0) {
        if (!dot) {
          dot = document.createElement("span");
          dot.className = "filter-active-dot";
          dot.setAttribute("aria-hidden", "true");
          filterBtn.appendChild(dot);
        }
        dot.textContent = String(ctx.activeCount);
      } else if (dot) {
        dot.remove();
      }
    }
    if (!ctx.isMulti) {
      const confirmBtn = document.querySelector(`[data-action="${ctx.confirmAction}"]`);
      if (confirmBtn) confirmBtn.disabled = !ctx.canConfirm;
    }
  }

  function renderModal() {
    const dialog = document.getElementById("app-dialog");
    if (!dialog) return;
    const dialogStage = getDialogStage(dialog);
    if (!state.modal) {
      hideDialogNestedPopovers();
      dialog.classList.remove("is-alert");
      dialog.setAttribute("closedby", "any");
      dialog.dataset.modalType = "";
      if (dialog.open) dialog.close();
      dialogStage.innerHTML = "";
      return;
    }

    const modal = state.modal;
    const sameModalType = dialog.open && dialog.dataset.modalType === modal.type;
    const prevSheetBodyScroll = sameModalType ? (dialogStage.querySelector(".sheet-body")?.scrollTop || 0) : 0;
    const prevPickerListScroll = sameModalType ? (dialogStage.querySelector(".picker-list")?.scrollTop || 0) : 0;

    const commitDialog = (html) => {
      dialog.dataset.modalType = modal.type;
      dialogStage.innerHTML = html;
      if (!dialog.open) dialog.showModal();
      if (sameModalType) {
        const nextBody = dialogStage.querySelector(".sheet-body");
        if (nextBody && prevSheetBodyScroll) nextBody.scrollTop = prevSheetBodyScroll;
        const nextList = dialogStage.querySelector(".picker-list");
        if (nextList && prevPickerListScroll) nextList.scrollTop = prevPickerListScroll;
      }
      bindPickerScrollFade(dialogStage);
    };

    const activeId = document.activeElement ? document.activeElement.id : null;
    const selPos = (activeId === "add-member-search" || activeId === "zpp-search" || activeId === "unified-member-search" || activeId === "csv-raw-input") ? document.activeElement.selectionStart : null;

    const closeBtn = `<button type="button" class="glass-circle" data-action="close-modal" aria-label="${esc(t("close"))}">${ICONS.close}</button>`;
    const backBtn = state.sheetStack.length
      ? `<button type="button" class="glass-circle" data-action="sheet-back" aria-label="${esc(t("back"))}">${ICONS.back}</button>`
      : "";
    dialog.classList.toggle("is-alert", modal.type === "confirm");
    dialog.setAttribute("closedby", modal.type === "rollcall-gate" ? "none" : "any");

    if (modal.type === "decline-request" && V28) {
      commitDialog(V28.renderDeclineAlertModal(modal, { t, ICONS, renderSheetShell, closeBtn, state }));
      return;
    }

    if (modal.type === "teams-pack" && V28) {
      commitDialog(V28.renderTeamsPackModal(modal, { t, ICONS, renderSheetShell, closeBtn }));
      return;
    }

    // 0. Authentic 320px Apple HIG Alert (#B7 — Zero × Close Button, Equal Full-Capsule Pills)
    if (modal.type === "confirm") {
      commitDialog(`
        <div class="alert-shell">
          <div class="alert-copy">
            <h1 id="dialog-title" class="alert-title">${esc(modal.title || t("confirm"))}</h1>
            ${modal.msg ? `<p class="alert-body">${esc(modal.msg)}</p>` : ""}
          </div>
          <div class="alert-actions">
            <button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(modal.cancelLabel || t("cancel"))}</button>
            <button type="button" class="capsule-btn ${modal.danger ? "danger" : "primary"}" data-action="modal-confirm-ok">${esc(modal.confirmLabel || t("confirm"))}</button>
          </div>
        </div>
      `);
      return;
    }

    // 0B. Password Reset Result Card (#A13)
    if (modal.type === "cred-reset-result") {
      commitDialog(renderSheetShell({
        headerHtml: `
          <div>
            <h1 id="dialog-title" class="dialog-title">${esc(t("resetPwDoneTitle"))}</h1>
            <div class="dialog-subtitle">${esc(modal.targetCode)} · ${esc(modal.targetName)}</div>
          </div>
          ${closeBtn}
        `,
        bodyHtml: `
          <p class="confirm-dialog-msg">${esc(t("resetPwDoneMsg", { name: modal.targetName }))}</p>
          <div class="cred-reset-result">
            <span class="section-eyebrow">${esc(t("accountPassword"))}</span>
            <span class="cred-reset-code">${esc(modal.password)}</span>
          </div>
        `,
        footerHtml: `
          <button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("done"))}</button>
          <button type="button" class="capsule-btn primary" data-action="copy-reset-cred" data-target-code="${esc(modal.targetCode)}" data-password="${esc(modal.password)}">
            ${ICONS.copy}<span>${esc(t("copySignInDetails"))}</span>
          </button>
        `
      }));
      return;
    }

    // 1. Person Info Sheet (#A14 Minimalist Upper-Card HHC Redesign + #C4 Zone Remove Footer + #C2 <20 Count + Item #4 Pending New Teacher)
    if (modal.type === "person") {
      const { kind, id } = modal;
      if (kind === "teacher") {
        const knownTch = getTeacher(id) || SEED_TEACHERS_BY_CODE.get(id);
        const pendingMatch = !knownTch
          ? ((state.pendingRequests || []).find((r) => (modal.pendingId && r.id === modal.pendingId) || r.hostCode === id) || null)
          : null;
        const tch = knownTch || (pendingMatch
          ? { code: pendingMatch.hostCode || id, name: pendingMatch.hostName || id, englishName: pendingMatch.hostNameEn || "", role: "Host Teacher", department: "School Staff", isPendingNew: true }
          : { code: id, name: id, englishName: "", role: "Host Teacher", department: "School Staff" });
        const assigned = getTeacherEventAssignments(tch.code);
        const pendingForTeacher = (state.pendingRequests || []).filter((r) => r.status === "PENDING" && r.hostCode === tch.code);
        const isInternal = isInternalCaTeacher(tch);
        const chairs = sortRosterEntries(getChairs());

        dialogStage.innerHTML = renderSheetShell({
          headerHtml: `
            <div class="sheet-header-lead">
              ${backBtn}
              <div class="person-sheet-hero">
                ${renderAvatar("teacher", tch.code, "xl", { fallbackName: tch.name || displayTeacherName(tch) })}
                <div>
                  <h1 id="dialog-title" class="dialog-title">${esc(displayTeacherName(tch))}</h1>
                  <div class="person-meta-line">
                    <span>${esc(tch.code)}</span>
                    <span>·</span>
                    <span>${esc(tch.isPendingNew ? t("newTeacherTag") : (isInternal ? t("caTeacherTag") : t("hostTeacherTag")))}</span>
                  </div>
                </div>
              </div>
            </div>
            ${closeBtn}
          `,
          bodyHtml: `
            ${isInternal && chairs.length ? `
              <div class="person-org-strip">
                <div class="person-org-group">
                  <span class="section-eyebrow">${esc(t("orgChairsPlain"))}</span>
                  <div class="person-org-chips">
                    ${chairs.map((c) => renderPersonOrgChip("student", c.id)).join("")}
                  </div>
                </div>
              </div>
            ` : ""}
            ${tch.isPendingNew ? `<p class="row-sub">${esc(t("newTeacherHint"))}</p>` : renderCredentialRow(tch.code, tch.name)}
            ${pendingForTeacher.length ? `
              <section class="section-block" style="gap:8px;">
                <span class="section-eyebrow">${esc(t("pendingSection"))}</span>
                <div class="sheet-event-list">
                  ${pendingForTeacher.map((r) => `
                    <div class="nav-row" style="cursor:default;">
                      <span class="row-stack">
                        <span class="row-name">${esc(V28 ? V28.formatRequestTitle(r, I18N ? I18N.resolveLocale() : "zh-HK") : r.title)}</span>
                        <span class="row-sub">${esc(r.dateIso)} · ${esc(r.venue || "")}</span>
                      </span>
                    </div>
                  `).join("")}
                </div>
              </section>
            ` : ""}
            <section class="section-block" style="gap:8px;">
              <span class="section-eyebrow">${esc(showCount(assigned.length) ? t("eventsCount", { n: assigned.length }) : t("eventsPlain"))}</span>
              ${assigned.length ? `
                <div class="sheet-event-list">
                  ${assigned.map((a) => `
                    <button type="button" class="nav-row" data-action="jump-event-from-dialog" data-event="${esc(a.eventId)}">
                      <span class="row-stack">
                        <span class="row-name">${esc(a.eventName)}</span>
                        <span class="row-sub">${esc(a.dateShort)} · ${esc(a.venue)}</span>
                      </span>
                      <span class="nav-trailing">${ICONS.chevronRight}</span>
                    </button>
                  `).join("")}
                </div>
              ` : `<span class="row-sub">${esc(t("noAssignedEvents"))}</span>`}
            </section>
          `
        });
        if (!dialog.open) dialog.showModal();
        return;
      }

      const m = getMember(id) || SEED_MEMBERS_BY_ID.get(id) || state.members[0];
      const assigned = getStudentEventAssignments(m.id);
      const praiseCount = state.praises.filter((p) => p.nomineeId === m.id).length;
      const isChair = m.team === "主席";
      const isLeadRole = isStudentGroupLead(m);
      const teamLeads = sortRosterEntries(getTeamCoLeads(m.team));
      const otherCoLeads = teamLeads.filter((x) => x.id !== m.id);
      const chairs = sortRosterEntries(getChairs());
      const caTeachers = getInternalCaTeachers();
      const roleDisp = getMemberRoleDisplay(m);

      let orgStripHtml = "";
      if (isChair && caTeachers.length) {
        orgStripHtml = `
          <div class="person-org-strip">
            <div class="person-org-group">
              <span class="section-eyebrow">${esc(t("orgCaTeachers"))}</span>
              <div class="person-org-chips">
                ${caTeachers.map((tch) => renderPersonOrgChip("teacher", tch.code, modal.eventId || "")).join("")}
              </div>
            </div>
          </div>
        `;
      } else if (isLeadRole) {
        orgStripHtml = `
          <div class="person-org-strip">
            ${otherCoLeads.length ? `
              <div class="person-org-group">
                <span class="section-eyebrow">${esc(t("orgPartner"))}</span>
                <div class="person-org-chips">
                  ${otherCoLeads.map((l) => renderPersonOrgChip("student", l.id, modal.eventId || "")).join("")}
                </div>
              </div>
            ` : ""}
            ${chairs.length ? `
              <div class="person-org-group">
                <span class="section-eyebrow">${esc(t("orgChairs"))}</span>
                <div class="person-org-chips">
                  ${chairs.map((c) => renderPersonOrgChip("student", c.id, modal.eventId || "")).join("")}
                </div>
              </div>
            ` : ""}
          </div>
        `;
      } else if (teamLeads.length) {
        orgStripHtml = `
          <div class="person-org-strip">
            <div class="person-org-group">
              <span class="section-eyebrow">${esc(t("orgTeamLeads"))}</span>
              <div class="person-org-chips">
                ${teamLeads.map((l) => renderPersonOrgChip("student", l.id, modal.eventId || "")).join("")}
              </div>
            </div>
          </div>
        `;
      }

      dialogStage.innerHTML = renderSheetShell({
        headerHtml: `
          <div class="sheet-header-lead">
            ${backBtn}
            <div class="person-sheet-hero">
              ${renderAvatar("student", m.id, "xl", { eventId: modal.eventId || "", fallbackName: m.name })}
              <div>
                <h1 id="dialog-title" class="dialog-title">${esc(m.name)}</h1>
                <div class="person-meta-line">
                  <span>${esc(m.id)}</span>
                  <span>·</span>
                  ${m.team ? `
                    <button type="button" class="person-team-link" data-action="inspect-group" data-team="${esc(m.team)}">
                      <span>${esc(displayTeamName(m.team))}</span>
                      ${ICONS.chevronRight}
                    </button>
                  ` : ""}
                  ${isLeadRole ? `<span>${esc(roleDisp)}</span>` : ""}
                </div>
              </div>
            </div>
          </div>
          ${closeBtn}
        `,
        bodyHtml: `
          ${orgStripHtml}

          ${(() => {
            const rs = computeMemberRingStatus(m);
            const bPct = rs.tier === "bronze" ? Math.round(rs.progress * 100) : (rs.tier === "silver" || rs.tier === "gold" ? 100 : 0);
            const sPct = rs.tier === "silver" ? Math.round(rs.progress * 100) : (rs.tier === "gold" ? 100 : 0);
            const gPct = rs.tier === "gold" ? Math.round(rs.progress * 100) : 0;
            const stageLabel = rs.isGoldFull
              ? t("tierGoldFull")
              : (rs.tier === "gold"
                ? t("tierGold")
                : (rs.isSilverFull ? t("tierSilverFull") : (rs.tier === "silver" ? t("tierSilver") : t("tierBronze"))));
            const dotCls = rs.tier === "gold" ? "is-gold" : (rs.tier === "silver" ? "is-silver" : "is-bronze");
            const unlockBadge = rs.chairEligible
              ? `<span class="ring-rail-unlocked is-chair">${ICONS.star}<span>${esc(t("chairEligible"))}</span></span>`
              : (rs.leadEligible
                ? `<span class="ring-rail-unlocked is-lead">${ICONS.star}<span>${esc(t("leadEligible"))}</span></span>`
                : "");
            return `
              <div class="ring-rail-block" aria-label="${esc(stageLabel)}">
                <div class="ring-rail-head">
                  <span class="ring-rail-stage"><span class="sf-tier-dot ${dotCls}" aria-hidden="true"></span>${esc(stageLabel)}</span>
                  ${unlockBadge}
                </div>
                <div class="ring-rail-track" aria-hidden="true">
                  <span class="ring-rail-seg"><span class="ring-rail-fill is-bronze" style="inline-size:${bPct}%"></span></span>
                  <span class="ring-rail-seg"><span class="ring-rail-fill is-silver" style="inline-size:${sPct}%"></span></span>
                  <span class="ring-rail-seg"><span class="ring-rail-fill is-gold" style="inline-size:${gPct}%"></span></span>
                </div>
              </div>
            `;
          })()}

          ${canViewTermRecord() ? `
            <div class="stat-strip" aria-label="${esc(t("termRecord"))}">
              <div class="stat-cell">
                <span class="stat-val">${m.attendanceCount}</span>
                <span class="stat-lbl">${esc(t("events"))}</span>
              </div>
              <div class="stat-cell">
                <span class="stat-val">${praiseCount}</span>
                <span class="stat-lbl">${esc(t("recognitions"))}</span>
              </div>
            </div>
          ` : ""}
          ${renderCredentialRow(m.id, m.name)}
          <section class="section-block" style="gap:8px;">
            <span class="section-eyebrow">${esc(showCount(assigned.length) ? t("eventsCount", { n: assigned.length }) : t("eventsPlain"))}</span>
            ${assigned.length ? `
              <div class="sheet-event-list">
                ${assigned.map((a) => `
                  <button type="button" class="nav-row" data-action="jump-event-from-dialog" data-event="${esc(a.eventId)}">
                    <span class="row-stack">
                      <span class="row-name">${esc(a.eventName)}</span>
                      <span class="row-sub">${esc(a.dateShort)} · ${esc(a.venue)}</span>
                    </span>
                    <span class="nav-trailing">${ICONS.chevronRight}</span>
                  </button>
                `).join("")}
              </div>
            ` : `<span class="row-sub">${esc(t("noUpcomingEvents"))}</span>`}
          </section>
        `
      });
      if (!dialog.open) dialog.showModal();
      return;
    }

    // 1B. Group Info Sheet
    if (modal.type === "group") {
      const dispName = displayTeamName(modal.teamName);
      const isChairGroup = dispName === "主席";
      const chairs = sortRosterEntries(getChairs());
      const caTeachers = getInternalCaTeachers();
      const groupMembers = isChairGroup
        ? chairs
        : sortRosterEntries(state.members.filter((m) => m.team === dispName));

      dialogStage.innerHTML = renderSheetShell({
        headerHtml: `
          <div class="sheet-header-lead">
            ${backBtn}
            <h1 id="dialog-title" class="dialog-title">${esc(dispName)}</h1>
          </div>
          ${closeBtn}
        `,
        bodyHtml: isChairGroup ? `
          <div class="sheet-chip-grid">
            ${chairs.map((c) => renderGroupMemberRow("student", c.id)).join("")}
          </div>
          <div class="person-chips">
            ${caTeachers.map((tch) => renderPersonChip("teacher", tch.code)).join("")}
          </div>
        ` : `
          <div class="sheet-chip-grid">
            ${groupMembers.map((m) => renderGroupMemberRow("student", m.id)).join("")}
          </div>
        `
      });
      if (!dialog.open) dialog.showModal();
      return;
    }

    // 2. Awardee Sheet
    if (modal.type === "awardee") {
      const isEdit = modal.awardeeIdx >= 0;
      const d = modal.data;
      commitDialog(renderSheetShell({
        headerHtml: `<h1 id="dialog-title" class="dialog-title">${esc(isEdit ? t("editAwardee") : t("addAwardee"))}</h1>${closeBtn}`,
        bodyHtml: `
          <div class="field-stack">
            <div class="edit-grid-time-venue">
              <input class="field-input" type="text" value="${esc(d.cls)}" data-modal-field="cls" placeholder="${esc(t("classPh"))}" aria-label="${esc(t("classPh"))}">
              <input class="field-input" type="text" value="${esc(d.name)}" data-modal-field="name" placeholder="${esc(t("studentNamePh"))}" aria-label="${esc(t("studentNamePh"))}">
            </div>
            <textarea class="field-textarea is-compact-auto" rows="2" data-modal-field="award" placeholder="${esc(t("awardPh"))}" aria-label="${esc(t("awardPh"))}">${esc(d.award || "")}</textarea>
            <input class="field-input" type="text" value="${esc(d.note || "")}" data-modal-field="note" placeholder="${esc(t("notePh"))}" aria-label="${esc(t("notePh"))}">
          </div>
        `,
        footerHtml: `
          ${isEdit ? `<button type="button" class="capsule-btn danger" data-action="modal-remove-awardee">${ICONS.trash}<span>${esc(t("remove"))}</span></button>` : `<button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("cancel"))}</button>`}
          <button type="button" class="capsule-btn primary" data-action="modal-save-awardee">${esc(isEdit ? t("done") : t("add"))}</button>
        `
      }));
      return;
    }

    // 3. Bulk Paste Awardees Sheet
    if (modal.type === "bulk-paste" && state.draft) {
      const rounds = state.draft.awardRounds || [];
      const activeRoundLabel = rounds.length
        ? ((rounds[modal.data.roundIdx] && rounds[modal.data.roundIdx].title) || t("roundN", { n: Math.max(1, Number(modal.data.roundIdx) + 1) }))
        : t("newRound1");
      commitDialog(renderSheetShell({
        headerHtml: `<h1 id="dialog-title" class="dialog-title">${esc(t("pasteList"))}</h1>${closeBtn}`,
        bodyHtml: `
          <div class="field-stack">
            <button type="button" class="hig-select-btn modal-trigger" data-action="open-hig-select" data-select-kind="modal-round" aria-label="${esc(t("roundTitle"))}">
              <span>${esc(activeRoundLabel)}</span>
              ${ICONS.chevronUpDown}
            </button>
            <textarea class="field-textarea tall" data-modal-field="raw" placeholder="${esc(t("pasteAwardeesPh"))}" aria-label="${esc(t("awardeeList"))}">${esc(modal.data.raw || "")}</textarea>
          </div>
        `,
        footerHtml: `
          <button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("cancel"))}</button>
          <button type="button" class="capsule-btn primary" data-action="modal-import-awardees">${esc(t("importAwardees"))}</button>
        `
      }));
      return;
    }

    // 4. Round Sheet
    if (modal.type === "round") {
      const isEdit = modal.roundIdx >= 0;
      commitDialog(renderSheetShell({
        headerHtml: `<h1 id="dialog-title" class="dialog-title">${esc(isEdit ? t("editRound") : t("addRound"))}</h1>${closeBtn}`,
        bodyHtml: `
          <textarea class="field-textarea is-compact-auto" rows="2" data-modal-field="title" placeholder="${esc(t("roundTitle"))}" aria-label="${esc(t("roundTitle"))}">${esc(modal.data.title)}</textarea>
        `,
        footerHtml: `
          ${isEdit ? `<button type="button" class="capsule-btn danger" data-action="modal-remove-round">${ICONS.trash}<span>${esc(t("removeRound"))}</span></button>` : `<button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("cancel"))}</button>`}
          <button type="button" class="capsule-btn primary" data-action="modal-save-round">${esc(isEdit ? t("apply") : t("addRound"))}</button>
        `
      }));
      return;
    }

    // 5. Unified Smart Member Picker Sheet (Shared by BOTH Duty Roster Add Member & Zone Multi-Select)
    if ((modal.type === "add-roster-member" && state.draft) || modal.type === "zone-people-picker") {
      const ctx = getUnifiedPickerState();
      if (!ctx) return;
      const { isMulti, d, flt, filtered, sheetTitle, sheetSub, activeCount, confirmAction, confirmLabel, canConfirm } = ctx;

      commitDialog(renderSheetShell({
        headerHtml: `
          <div>
            <h1 id="dialog-title" class="dialog-title">${esc(sheetTitle)}</h1>
            ${sheetSub ? `<div class="dialog-subtitle">${esc(sheetSub)}</div>` : ""}
          </div>
          ${closeBtn}
        `,
        bodyHtml: `
          ${isMulti ? renderSelectionMixVisual(d.selectedIds || [], modal.zoneTarget || 0) : ""}
          <div class="smart-filter-bar">
            <label class="glass-search">
              ${ICONS.search}
              <input id="unified-member-search" type="search" value="${esc(d.query || "")}" data-modal-search="query" placeholder="${esc(t("searchStudentSmartPh"))}">
            </label>
            <button type="button" class="filter-icon-btn ${activeCount ? "has-active" : ""}" data-action="open-smart-filter" data-filter-scope="modal" data-popover-align="end" aria-label="${esc(t("filterMembers"))}" title="${esc(t("filterMembers"))}">
              ${ICONS.sliders}
              ${activeCount ? `<span class="filter-active-dot" aria-hidden="true">${activeCount}</span>` : ""}
            </button>
          </div>
          <div id="unified-active-tokens">${renderActiveSmartFilterTokens(flt, "modal", true)}</div>
          <div id="unified-picker-list" class="picker-list" role="listbox" aria-multiselectable="${isMulti}" aria-label="${esc(t("studentRoster"))}">
            ${renderUnifiedPickerRowsHtml(ctx)}
          </div>
          ${!isMulti && filtered.length ? `
            <input class="field-input" type="text" value="${esc(d.role || "")}" data-modal-field="role" placeholder="${esc(t("roleOptional"))}" aria-label="${esc(t("roleLabel"))}">
          ` : ""}
        `,
        footerHtml: `
          <button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("cancel"))}</button>
          <button type="button" class="capsule-btn primary" data-action="${confirmAction}" ${canConfirm ? "" : "disabled"}>${esc(confirmLabel)}</button>
        `
      }));
      if (activeId === "unified-member-search") {
        const inp = document.getElementById("unified-member-search");
        if (inp) {
          inp.focus();
          if (selPos !== null) inp.setSelectionRange(selPos, selPos);
        }
      }
      return;
    }

    // 6. Add Team Sheet
    if (modal.type === "add-team" && state.draft) {
      const available = TEAMS.filter((tm) => !state.draft.dutyTeams.some((et) => et.teamId === tm.id || displayTeamName(et.teamName, et.teamId) === tm.name));
      if (!modal.data.teamId && available.length) modal.data.teamId = available[0].id;
      const activeTeamObj = available.find((tm) => tm.id === modal.data.teamId) || available[0];
      commitDialog(renderSheetShell({
        headerHtml: `<h1 id="dialog-title" class="dialog-title">${esc(t("addTeam"))}</h1>${closeBtn}`,
        bodyHtml: available.length ? `
          <button type="button" class="hig-select-btn modal-trigger" data-action="open-hig-select" data-select-kind="modal-team" aria-label="${esc(t("teamLabel"))}">
            <span>${esc(activeTeamObj ? formatTeamLabel(activeTeamObj.name) : "")}</span>
            ${ICONS.chevronUpDown}
          </button>
        ` : `<div class="row-sub">${esc(t("allTeamsAdded"))}</div>`,
        footerHtml: available.length
          ? `<button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("cancel"))}</button><button type="button" class="capsule-btn primary" data-action="modal-add-team">${esc(t("addTeam"))}</button>`
          : ""
      }));
      return;
    }

    // 7. Guest Sheet
    if (modal.type === "guest") {
      const isEdit = modal.guestIdx >= 0;
      const d = modal.data;
      commitDialog(renderSheetShell({
        headerHtml: `<h1 id="dialog-title" class="dialog-title">${esc(isEdit ? t("editGuest") : t("addGuest"))}</h1>${closeBtn}`,
        bodyHtml: `
          <div class="field-stack">
            <input class="field-input" type="text" value="${esc(d.name)}" data-modal-field="name" placeholder="${esc(t("guestNamePh"))}" aria-label="${esc(t("guestNamePh"))}">
            <div class="edit-grid-2">
              <input class="field-input" type="text" value="${esc(d.title)}" data-modal-field="title" placeholder="${esc(t("titlePh"))}" aria-label="${esc(t("titlePh"))}">
              <input class="field-input" type="text" value="${esc(d.role)}" data-modal-field="role" placeholder="${esc(t("roleLabel"))}" aria-label="${esc(t("roleLabel"))}">
            </div>
          </div>
        `,
        footerHtml: `
          ${isEdit ? `<button type="button" class="capsule-btn danger" data-action="modal-remove-guest">${ICONS.trash}<span>${esc(t("remove"))}</span></button>` : `<button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("cancel"))}</button>`}
          <button type="button" class="capsule-btn primary" data-action="modal-save-guest">${esc(isEdit ? t("apply") : t("add"))}</button>
        `
      }));
      return;
    }

    // 8. Shift / Zone Sheet
    if (modal.type === "shift") {
      const isEdit = modal.itemIdx >= 0;
      const d = modal.data;
      const leads = sortRosterEntries(state.members.filter((m) => m.adminRole === "Event Lead" || m.adminRole === "Co-Lead"));
      commitDialog(renderSheetShell({
        headerHtml: `<h1 id="dialog-title" class="dialog-title">${esc(isEdit ? t("editShift") : t("addShift"))}</h1>${closeBtn}`,
        bodyHtml: `
          <div class="field-stack">
            <input class="field-input" type="text" value="${esc(d.title)}" data-modal-field="title" placeholder="${esc(t("shiftTitle"))}" aria-label="${esc(t("shiftTitle"))}">
            <div class="edit-grid-2">
              <div class="icon-input-wrap">
                ${ICONS.clock}
                <input class="field-input" type="text" value="${esc(d.time)}" data-modal-field="time" placeholder="${esc(t("timePh"))}" aria-label="${esc(t("timePh"))}">
              </div>
              <div class="icon-input-wrap">
                ${ICONS.people}
                <input class="field-input" type="number" min="1" max="50" value="${esc(d.target)}" data-modal-field="target" placeholder="${esc(t("targetPh"))}" aria-label="${esc(t("targetPh"))}">
              </div>
            </div>
            <div class="edit-grid-2">
              <div class="icon-input-wrap">
                ${ICONS.pin}
                <input class="field-input" type="text" value="${esc(d.venue)}" data-modal-field="venue" placeholder="${esc(t("venue"))}" aria-label="${esc(t("venue"))}">
              </div>
              <button type="button" class="hig-select-btn modal-trigger" data-action="open-hig-select" data-select-kind="modal-contact" aria-label="${esc(t("onSiteContact"))}">
                <span>${esc((() => { const m = leads.find((x) => x.id === d.contactId) || leads[0]; return m ? `${m.id} ${m.name}` : "—"; })())}</span>
                ${ICONS.chevronUpDown}
              </button>
            </div>
            <textarea class="field-textarea is-compact-auto" rows="2" data-modal-field="desc" placeholder="${esc(t("dutiesPh"))}" aria-label="${esc(t("dutiesPh"))}">${esc(d.desc)}</textarea>
            <textarea class="field-textarea" data-modal-field="authorityText" placeholder="${esc(t("onSiteNotesPh"))}" aria-label="${esc(t("onSiteNotesPh"))}">${esc(d.authorityText)}</textarea>
          </div>
        `,
        footerHtml: `
          ${isEdit ? `<button type="button" class="capsule-btn danger" data-action="modal-remove-shift">${ICONS.trash}<span>${esc(t("remove"))}</span></button>` : `<button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("cancel"))}</button>`}
          <button type="button" class="capsule-btn primary" data-action="modal-save-shift">${esc(isEdit ? t("apply") : t("add"))}</button>
        `
      }));
      return;
    }

    // 9. Select Teachers Sheet (Unified Flat List + Formal Names + Capsule Footer)
    if (modal.type === "pick-teachers" && state.eventEditor) {
      const caList = state.teachers.filter((tch) => isInternalCaTeacher(tch));
      const hostList = state.teachers.filter((tch) => !isInternalCaTeacher(tch));
      const selected = new Set(state.eventEditor.teacherCodes || []);
      const renderTeacherPickerRow = (tch) => {
        const isSel = selected.has(tch.code);
        const disp = displayTeacherName(tch);
        return `
          <button type="button" class="picker-row ${isSel ? "selected" : ""}" data-action="ed-toggle-teacher-in-sheet" data-code="${esc(tch.code)}" aria-pressed="${isSel}">
            <span class="row-lead">
              ${renderAvatar("teacher", tch.code, "sm", { fallbackName: disp })}
              <span class="row-stack">
                <span class="row-name">${esc(disp)}</span>
                <span class="row-sub">${esc(tch.code)}</span>
              </span>
            </span>
            <span class="picker-check ${isSel ? "is-checked" : ""}" aria-hidden="true">${ICONS.check}</span>
          </button>
        `;
      };

      commitDialog(renderSheetShell({
        headerHtml: `<h1 id="dialog-title" class="dialog-title">${esc(t("pickTeachers"))}</h1>${closeBtn}`,
        bodyHtml: `
          <section class="section-block" style="gap:4px;">
            <div class="section-eyebrow">${esc(t("caTeachers"))}</div>
            <div class="picker-list" style="max-block-size:none;">
              ${caList.map(renderTeacherPickerRow).join("")}
            </div>
          </section>
          <section class="section-block" style="gap:4px;">
            <div class="section-eyebrow">${esc(t("hostTeachers"))}</div>
            <div class="picker-list" style="max-block-size:158px;">
              ${hostList.map(renderTeacherPickerRow).join("")}
            </div>
          </section>
          <div class="pick-teacher-add-row">
            <input class="field-input" type="text" value="${esc(modal.data.code || "")}" data-modal-field="code" placeholder="${esc(t("otherTeacherCode"))}" aria-label="${esc(t("otherTeacherCode"))}">
            <button type="button" class="capsule-btn tonal compact-cap" data-action="modal-add-teacher-code">${esc(t("add"))}</button>
          </div>
        `,
        footerHtml: `<button type="button" class="capsule-btn primary" data-action="close-modal">${esc(t("done"))}</button>`,
        footerEnd: true
      }));
      return;
    }

    // 9B. Support Request Link (Self-Generating, Copy-Only)
    if (modal.type === "applications") {
      const token = state.intakeToken || INTAKE_STAFF_TOKEN;
      const shareUrl = `https://ca.tmcss.edu.hk/apply?staff=${token}`;
      const isCopied = state.copiedKey === "request-page-link";
      dialogStage.innerHTML = renderSheetShell({
        headerHtml: `
          <h1 id="dialog-title" class="dialog-title">${esc(t("requestLinkTitle"))}</h1>
          ${closeBtn}
        `,
        bodyHtml: `
          <div class="request-link-display">
            ${ICONS.link}
            <span class="request-link-url">${esc(shareUrl)}</span>
          </div>
        `,
        footerHtml: `
          <button type="button" class="capsule-btn primary" data-action="modal-copy-request-link">
            ${isCopied ? ICONS.check : ICONS.copy}
            <span>${esc(isCopied ? t("copied") : t("copyLink"))}</span>
          </button>
        `,
        footerEnd: true
      });
      if (!dialog.open) dialog.showModal();
      return;
    }

    // 9C. PWA Phone Notifications Setup Sheet (Declarative Web Push + Teams Auto-Fallback)
    if (modal.type === "notifications") {
      const isIos = state.pushPlatform === "ios";
      const isOn = Boolean(state.pushEnabled);
      dialogStage.innerHTML = renderSheetShell({
        headerHtml: `
          <h1 id="dialog-title" class="dialog-title">${esc(t("notifications"))}</h1>
          ${closeBtn}
        `,
        bodyHtml: `
          <div class="notif-sheet-stack">
            <div class="segmented notif-platform-seg" role="radiogroup" aria-label="${esc(t("notifications"))}">
              <button type="button" role="radio" aria-checked="${isIos}" class="seg-item ${isIos ? "active" : ""}" data-action="notif-set-platform" data-platform="ios">${esc(t("notifPlatformIos"))}</button>
              <button type="button" role="radio" aria-checked="${!isIos}" class="seg-item ${!isIos ? "active" : ""}" data-action="notif-set-platform" data-platform="other">${esc(t("notifPlatformOther"))}</button>
            </div>
            <div class="notif-card">
              <div class="notif-row">
                <span class="notif-row-lead">
                  ${ICONS.bell}
                  <span>${esc(t("notifLockScreen"))}</span>
                </span>
                <span class="notif-state-pill ${isOn ? "is-on" : ""}">
                  <span class="notif-status-dot ${isOn ? "is-on" : ""}" aria-hidden="true"></span>
                  <span>${esc(isOn ? t("notifOn") : t("notifOff"))}</span>
                </span>
              </div>
              <div class="notif-row">
                <span class="notif-row-lead">
                  ${ICONS.chat}
                  <span>${esc(t("notifBackup"))}</span>
                </span>
                <span class="notif-backup-val">${esc(t("notifBackupTeams"))}</span>
              </div>
            </div>
            ${isIos && !isOn ? `
              <div class="notif-steps">
                <div class="notif-step-row">
                  <span class="notif-step-icon">${ICONS.shareIos}</span>
                  <span>${esc(t("notifIosStep1"))}</span>
                </div>
                <div class="notif-step-row">
                  <span class="notif-step-icon">${ICONS.plusSquare}</span>
                  <span>${esc(t("notifIosStep2"))}</span>
                </div>
                <div class="notif-step-row">
                  <span class="notif-step-icon">${ICONS.bell}</span>
                  <span>${esc(t("notifIosStep3"))}</span>
                </div>
              </div>
            ` : ""}
          </div>
        `,
        footerHtml: isOn
          ? `
            <button type="button" class="capsule-btn tonal" data-action="notif-disable">${esc(t("notifDisableBtn"))}</button>
            <button type="button" class="capsule-btn primary" data-action="notif-send-test">
              ${ICONS.bell}
              <span>${esc(t("notifTestBtn"))}</span>
            </button>
          `
          : `
            <button type="button" class="capsule-btn primary" data-action="notif-enable">
              ${ICONS.bell}
              <span>${esc(t("notifEnableBtn"))}</span>
            </button>
          `,
        footerEnd: !isOn
      });
      if (!dialog.open) dialog.showModal();
      return;
    }

    // 11. H1 Mandatory Roll-Call Gate (Clear Event/Scope Header + Multi-Group Queue Signposting + Plain "Ask Other" Delegation)
    if (modal.type === "rollcall-gate") {
      const b = getBackend();
      const actorId = getCurrentActorId();
      const liveGates = b ? (b.getProactiveGates(actorId)?.blockingGates || []) : [];
      const gateIdx = Math.max(0, liveGates.findIndex((g) => g.gateKey === modal.gate?.gateKey));
      const gate = liveGates[gateIdx] || liveGates[0];
      if (!gate || !Array.isArray(gate.allMembers) || !gate.allMembers.length) {
        state.modal = null;
        dialog.setAttribute("closedby", "any");
        dialog.dataset.modalType = "";
        if (dialog.open) dialog.close();
        dialogStage.innerHTML = "";
        return;
      }
      modal.gate = gate;
      const gateEvent = state.events.find((x) => x.id === gate.eventId);
      const formatGateScope = (g) => (g ? formatRollCallScopeName(g.scopeKey, gateEvent) : "");
      const gateEventName = gateEvent ? cleanEventTitle(gateEvent) : (gate.eventName || "");
      const gateScopeLabel = formatGateScope(gate);
      const gateSubtitle = [gateEventName, gateScopeLabel].filter(Boolean).join(" · ");
      const remainingAfter = Math.max(0, liveGates.length - 1);
      const isPostDebrief = gate.phase === "POST_DEBRIEF";
      const delegates = Array.isArray(gate.eligibleDelegates) ? gate.eligibleDelegates : [];
      const escalationCue = getEscalationReasonLabel(gate.tier, gate.escalationReason);

      if (modal.view === "delegate") {
        commitDialog(renderSheetShell({
          headerHtml: `
            <div class="sheet-header-lead">
              <button type="button" class="glass-circle" data-action="gate-delegate-back" aria-label="${esc(t("back"))}">${ICONS.back}</button>
              <div>
                <h1 id="dialog-title" class="dialog-title">${esc(t("delegateRollCall"))}</h1>
                <div class="dialog-subtitle">${esc(t("delegateSubtitle"))}</div>
              </div>
            </div>
          `,
          bodyHtml: delegates.length ? `
            <div class="picker-list" style="max-block-size:340px;" role="listbox" aria-label="${esc(t("chooseDelegate"))}">
              ${delegates.map((cand) => {
                const isTch = cand.kind === "teacher" || Boolean(getTeacher(cand.id));
                const mem = isTch ? null : (getMember(cand.id) || SEED_MEMBERS_BY_ID.get(cand.id));
                const tch = isTch ? (getTeacher(cand.id) || SEED_TEACHERS_BY_CODE.get(cand.id)) : null;
                const displayName = isTch ? displayTeacherName(tch || cand.id) : ((mem && mem.name) || cand.name || cand.id);
                const subRole = isTch
                  ? (tch ? `${tch.code} · ${t("caTeacherTag")}` : t("caTeacherTag"))
                  : (mem ? `${mem.id} · ${mem.team === "主席" ? t("memberRoleChair") : `${formatTeamLabel(mem.team)} ${getMemberRoleDisplay(mem)}`}` : cand.id);
                return `
                  <button type="button" class="picker-row" data-action="gate-pick-delegate" data-event-id="${esc(gate.eventId)}" data-session-id="${esc(gate.sessionId)}" data-scope-key="${esc(gate.scopeKey)}" data-phase="${esc(gate.phase || "ARRIVAL")}" data-delegate-id="${esc(cand.id)}">
                    <span class="row-lead">
                      ${renderAvatar(isTch ? "teacher" : "student", cand.id, "sm", { eventId: gate.eventId, fallbackName: displayName })}
                      <span class="row-stack">
                        <span class="row-name">${esc(displayName)}</span>
                        <span class="row-sub">${esc(subRole)}</span>
                      </span>
                    </span>
                    <span class="nav-trailing">${ICONS.chevronRight}</span>
                  </button>
                `;
              }).join("")}
            </div>
          ` : `<div class="row-sub">${esc(t("noEligibleDelegates"))}</div>`
        }));
        return;
      }

      const queueTabsHtml = liveGates.length > 1 ? `
        <div class="gate-queue-strip" role="tablist" aria-label="${esc(t("rollCall"))}">
          ${liveGates.map((gItem, idx) => {
            const active = gItem.gateKey === gate.gateKey;
            const label = formatGateScope(gItem);
            return `
              <button type="button" role="tab" aria-selected="${active}" class="gate-queue-tab ${active ? "active" : ""}" data-action="gate-switch-tab" data-gate-key="${esc(gItem.gateKey)}">
                <span>${esc(label)}</span>
                <span class="gate-queue-count">${gItem.allMembers.length - gItem.unmarkedCount}/${gItem.allMembers.length}</span>
              </button>
            `;
          }).join("")}
        </div>
      ` : "";
      const stepBadgeHtml = liveGates.length > 1
        ? `<span class="gate-step-pill" aria-label="${gateIdx + 1} / ${liveGates.length}">${gateIdx + 1} / ${liveGates.length}</span>`
        : "";
      const confirmBtnLabel = remainingAfter > 0
        ? t("rollCallNextGroup", { n: remainingAfter })
        : (isPostDebrief ? t("confirm") : t("rollCallFinish"));
      const animateStep = Boolean(modal.justAdvanced);
      modal.justAdvanced = false;

      commitDialog(renderSheetShell({
        headerHtml: `
          <div>
            <h1 id="dialog-title" class="dialog-title">${esc(isPostDebrief ? t("confirmAttendance") : t("rollCall"))}</h1>
            ${gateSubtitle ? `<div class="dialog-subtitle">${esc(gateSubtitle)}</div>` : ""}
          </div>
          ${stepBadgeHtml}
        `,
        bodyHtml: `
          ${queueTabsHtml}
          ${escalationCue ? `<div class="whisper-cue">${esc(escalationCue)}</div>` : ""}
          <div class="${animateStep ? "gate-step-enter" : ""}">
            ${gate.allMembers.map((row) => {
              const mid = row.memberId;
              const st = row.status || "UNMARKED";
              const isMarked = st !== "UNMARKED";
              const m = getMember(mid) || SEED_MEMBERS_BY_ID.get(mid);
              const attSel = st === "ATTENDED" || st === "COVERING";
              const lvSel = st === "LEAVE_EXCUSED" || st === "LEAVE_LATE_NOTICE";
              const abSel = st === "ABSENT_UNEXCUSED";
              return `
                <div class="gate-row">
                  <div class="row-lead">
                    ${renderAvatar("student", mid, "sm", { eventId: gate.eventId, fallbackName: m ? m.name : mid })}
                    <span class="row-name">${esc(m ? m.name : mid)}</span>
                  </div>
                  <div class="gate-quick-btns">
                    <button type="button" class="gate-mark-btn status-icon-badge tone-attended ${attSel ? "is-selected" : (isMarked ? "is-dim" : "")}" data-action="gate-mark" data-event-id="${esc(gate.eventId)}" data-session-id="${esc(gate.sessionId)}" data-member-id="${esc(mid)}" data-status="ATTENDED" aria-pressed="${attSel}" aria-label="${esc(`${m ? m.name : mid} ${t("attAttended")}`)}" title="${esc(t("attAttended"))}">
                      ${ICONS.check}
                    </button>
                    <button type="button" class="gate-mark-btn status-icon-badge tone-off ${lvSel ? "is-selected" : (isMarked ? "is-dim" : "")}" data-action="gate-mark" data-event-id="${esc(gate.eventId)}" data-session-id="${esc(gate.sessionId)}" data-member-id="${esc(mid)}" data-status="LEAVE_EXCUSED" aria-pressed="${lvSel}" aria-label="${esc(`${m ? m.name : mid} ${t("attLeave")}`)}" title="${esc(t("attLeave"))}">
                      ${ICONS.leave}
                    </button>
                    <button type="button" class="gate-mark-btn status-icon-badge tone-absent ${abSel ? "is-selected" : (isMarked ? "is-dim" : "")}" data-action="gate-mark" data-event-id="${esc(gate.eventId)}" data-session-id="${esc(gate.sessionId)}" data-member-id="${esc(mid)}" data-status="ABSENT_UNEXCUSED" aria-pressed="${abSel}" aria-label="${esc(`${m ? m.name : mid} ${t("attAbsent")}`)}" title="${esc(t("attAbsent"))}">
                      ${ICONS.close}
                    </button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `,
        footerHtml: `
          ${delegates.length ? `<button type="button" class="capsule-btn tonal" data-action="open-gate-delegate-view">${esc(t("delegate"))}</button>` : `<span></span>`}
          <button type="button" class="capsule-btn gold" data-action="gate-confirm" data-event-id="${esc(gate.eventId)}" data-session-id="${esc(gate.sessionId)}" data-scope-key="${esc(gate.scopeKey)}" data-phase="${esc(gate.phase || "ARRIVAL")}" ${gate.canConfirm ? "" : "disabled"}>
            ${ICONS.check}
            <span>${esc(confirmBtnLabel)}</span>
          </button>
        `
      }));
      return;
    }

    // 12. H4 Handover Picker Sheet
    if (modal.type === "handover") {
      const ev = state.events.find((e) => e.id === modal.eventId) || getCurrentEvent();
      const actorId = getCurrentActorId();
      const candidates = sortRosterEntries(
        state.members.filter((m) => m.id !== actorId && (m.team === "主席" || isStudentGroupLead(m) || m.adminRole === "Core")),
        ev ? ev.id : ""
      ).slice(0, 10);
      if (!modal.data.delegateId && candidates.length) modal.data.delegateId = candidates[0].id;
      commitDialog(renderSheetShell({
        headerHtml: `
          <div>
            <h1 id="dialog-title" class="dialog-title">${esc(t("eventLeadHandover"))}</h1>
            <div class="dialog-subtitle">${esc(ev ? cleanEventTitle(ev) : "")}</div>
          </div>
          ${closeBtn}
        `,
        bodyHtml: `
          <div class="picker-list" role="listbox" aria-label="${esc(t("eligibleDeputies"))}">
            ${candidates.map((m) => {
              const selected = modal.data.delegateId === m.id;
              return `
                <button type="button" role="option" aria-selected="${selected}" class="picker-row ${selected ? "selected" : ""}" data-action="modal-pick-delegate" data-member-id="${esc(m.id)}">
                  <span class="row-lead">
                    ${renderAvatar("student", m.id, "sm", { eventId: ev ? ev.id : "" })}
                    <span class="row-stack">
                      <span class="row-name">${esc(`${m.id} ${m.name}`)}</span>
                      <span class="row-sub">${esc(formatMemberCompactMeta(m))}</span>
                    </span>
                  </span>
                  <span class="picker-check ${selected ? "is-checked" : ""}" aria-hidden="true">${ICONS.check}</span>
                </button>
              `;
            }).join("")}
          </div>
          <textarea class="field-textarea is-compact-auto" rows="2" data-modal-field="reason" placeholder="${esc(t("handoverNote"))}" aria-label="${esc(t("handoverNote"))}">${esc(modal.data.reason || "")}</textarea>
        `,
        footerHtml: `
          <button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("cancel"))}</button>
          <button type="button" class="capsule-btn primary" data-action="modal-initiate-handover">${esc(t("initiateHandover"))}</button>
        `
      }));
      return;
    }

    // 13. H4 5-Line Deputy Quick Card Sheet
    if (modal.type === "deputy-card") {
      const card = modal.card || {};
      const delegate = getMember(modal.delegateId);
      dialogStage.innerHTML = renderSheetShell({
        headerHtml: `
          <div>
            <h1 id="dialog-title" class="dialog-title">${esc(t("deputyQuickCard"))}</h1>
            <div class="dialog-subtitle">${esc(delegate ? t("handoverTo", { name: delegate.name }) : t("tempEventLead"))}</div>
          </div>
          ${closeBtn}
        `,
        bodyHtml: `
          <div class="deputy-card-list">
            <div class="deputy-card-item">
              <span class="deputy-card-label">${esc(t("depReportingCoLeads"))}</span>
              <div class="person-chips">
                ${(card.whoReportsToYou || []).map((id) => renderPersonChip("student", id, { eventId: modal.eventId })).join("") || `<span class="row-sub">${esc(t("depNoneActive"))}</span>`}
              </div>
            </div>
            <div class="deputy-card-item">
              <span class="deputy-card-label">${esc(t("depWhenCallTeacher"))}</span>
              <span class="spec-value">${esc(card.whenToCallTeacher || t("depWhenCallDefault"))}</span>
            </div>
            <div class="deputy-card-item">
              <span class="deputy-card-label">${esc(t("depPendingRollCall"))}</span>
              <span class="row-name">${esc(t("depUnmarkedCount", { n: Number(card.currentUnmarkedCount || 0) }))}</span>
            </div>
            <div class="deputy-card-item">
              <span class="deputy-card-label">${esc(t("depActiveTeachers"))}</span>
              <div class="person-chips">
                ${(card.emergencyContacts || ["LFL"]).map((code) => renderPersonChip("teacher", code, { eventId: modal.eventId })).join("")}
              </div>
            </div>
          </div>
        `,
        footerHtml: `
          <button type="button" class="capsule-btn tonal" data-action="modal-decline-handover">${esc(t("decline"))}</button>
          <button type="button" class="capsule-btn primary" data-action="modal-accept-handover">${esc(t("acceptHandover"))}</button>
        `
      });
      if (!dialog.open) dialog.showModal();
      return;
    }

    // 14. H6 Activity Log + Snapshot-Backed Version Restore (Chair & CA Teacher)
    if (modal.type === "activity-log") {
      const ev = state.events.find((e) => e.id === modal.eventId) || getCurrentEvent();
      const b = getBackend();
      const backendLogs = b ? b.getEventAuditLog(ev ? ev.id : null) : [];
      const snapshots = ev ? (state.eventSnapshots[ev.id] || []) : [];
      const merged = [
        ...snapshots.map((sn) => ({
          actorId: sn.actorId,
          actorName: sn.actorName,
          summary: sn.summary,
          reason: "",
          timeLabel: sn.timeLabel,
          snapId: sn.id
        })),
        ...backendLogs
      ];
      dialogStage.innerHTML = renderSheetShell({
        headerHtml: `
          <div>
            <h1 id="dialog-title" class="dialog-title">${esc(t("activityLog"))}</h1>
            <div class="dialog-subtitle">${esc(ev ? cleanEventTitle(ev) : "")}</div>
          </div>
          ${closeBtn}
        `,
        bodyHtml: merged.length ? `
          <div class="audit-list">
            ${merged.map((entry) => {
              const isSystem = entry.actorId === "SYSTEM";
              const isTch = Boolean(getTeacher(entry.actorId));
              const avatarHtml = isSystem
                ? `<span class="audit-system-dot" aria-hidden="true">${ICONS.clock}</span>`
                : renderAvatar(isTch ? "teacher" : "student", entry.actorId, "sm", { eventId: ev ? ev.id : "" });
              const cleanReason = humanizeAuditReason(entry.reason);
              return `
                <div class="audit-row">
                  <div class="audit-lead">
                    ${avatarHtml}
                    <div class="row-stack">
                      <span class="row-name" style="font-size:14px;">${esc(entry.summary)}</span>
                      <span class="row-sub">${esc(entry.actorName)}${cleanReason ? ` · ${esc(cleanReason)}` : ""}</span>
                    </div>
                  </div>
                  <div class="audit-right">
                    <span class="audit-time">${esc(entry.timeLabel)}</span>
                    ${(entry.snapId && canManageEvents() && ev) ? `
                      <button type="button" class="audit-restore-btn" data-action="confirm-restore-version" data-event-id="${esc(ev.id)}" data-snap-id="${esc(entry.snapId)}">
                        ${esc(t("restore"))}
                      </button>
                    ` : ""}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        ` : `<div class="row-sub">${esc(t("noActivityYet"))}</div>`
      });
      if (!dialog.open) dialog.showModal();
      return;
    }

    // 15. Dynamic KPI Breakdown Sheet (#B11)
    if (modal.type === "kpi-breakdown") {
      const kpi = computeKpis();
      const key = modal.kpi || "recognitions";
      let title = t("kpiRecognitions");
      let desc = t("kpiDescRecognitions");
      let bigVal = `${kpi.praiseTotal}`;
      let subVal = t("kpiOfEvents", { a: kpi.praisedEvents, b: kpi.totalEvents });
      let pct = Math.min(100, Math.round((kpi.praisedEvents / kpi.totalEvents) * 100));
      let detailHtml = "";

      if (key === "recognitions") {
        detailHtml = `
          <section class="section-block" style="gap:6px;">
            <span class="section-eyebrow">${esc(t("kpiRecentRecognitions"))}</span>
            ${state.praises.length ? `
              <div class="sheet-event-list">
                ${state.praises.slice(0, 12).map((p) => `
                  <button type="button" class="nav-row" data-action="inspect-person" data-person-kind="student" data-person-id="${esc(p.nomineeId)}">
                    <span class="nav-row-lead">
                      ${renderAvatar("student", p.nomineeId, "sm", { fallbackName: p.nomineeName })}
                      <span class="row-stack">
                        <span class="row-name">${esc(p.nomineeName)} · ${esc(I18N ? I18N.fmtPraiseTag(p.tag) : p.tag)}</span>
                        <span class="row-sub">${esc(p.eventName)}</span>
                      </span>
                    </span>
                    <span class="nav-trailing">${ICONS.chevronRight}</span>
                  </button>
                `).join("")}
              </div>
            ` : `<span class="row-sub">${esc(t("noRecognitionsYet"))}</span>`}
          </section>
        `;
      } else if (key === "tour" || key === "skills") {
        const isTour = key === "tour";
        title = isTour ? t("kpiCampusTour") : t("kpiSkillsLogged");
        desc = isTour ? t("kpiDescCampusTour") : t("kpiDescSkillsLogged");
        bigVal = `${isTour ? kpi.tourPct : kpi.growthPct}%`;
        subVal = t("kpiOfStudents", { a: isTour ? kpi.tourCount : kpi.growthCount, b: kpi.totalStudents });
        pct = isTour ? kpi.tourPct : kpi.growthPct;
        const doneList = isTour ? kpi.tourCompleted : kpi.growthCompleted;
        const todoList = isTour ? kpi.tourPending : kpi.growthPending;
        detailHtml = `
          <section class="section-block" style="gap:6px;">
            <span class="section-eyebrow">${esc(t("kpiCountedStudents"))} (${doneList.length})</span>
            <div class="person-org-chips">
              ${doneList.slice(0, 24).map((m) => renderPersonOrgChip("student", m.id)).join("")}
            </div>
          </section>
          ${todoList.length ? `
            <section class="section-block" style="gap:6px;">
              <span class="section-eyebrow">${esc(t("kpiPendingStudents"))} (${todoList.length})</span>
              <div class="person-org-chips">
                ${todoList.slice(0, 20).map((m) => renderPersonOrgChip("student", m.id)).join("")}
              </div>
            </section>
          ` : ""}
        `;
      } else if (key === "officers") {
        title = t("kpiOfficersLed");
        desc = t("kpiDescOfficersLed");
        bigVal = `${kpi.ledEventsCount}/${kpi.totalEvents}`;
        subVal = `${kpi.ledEventsPct}%`;
        pct = kpi.ledEventsPct;
        detailHtml = `
          <section class="section-block" style="gap:6px;">
            <span class="section-eyebrow">${esc(t("kpiCountedEvents"))}</span>
            <div class="sheet-event-list">
              ${kpi.ledEventsList.map((evItem) => `
                <button type="button" class="nav-row" data-action="jump-event-from-dialog" data-event="${esc(evItem.id)}">
                  <span class="row-stack">
                    <span class="row-name">${esc(cleanEventTitle(evItem))}</span>
                    <span class="row-sub">${esc(getEventShortDate(evItem))} · ${esc(evItem.venue)}</span>
                  </span>
                  <span class="nav-trailing">${ICONS.chevronRight}</span>
                </button>
              `).join("")}
            </div>
          </section>
        `;
      }

      dialogStage.innerHTML = renderSheetShell({
        headerHtml: `
          <div>
            <h1 id="dialog-title" class="dialog-title">${esc(title)}</h1>
            <div class="dialog-subtitle">${esc(subVal)}</div>
          </div>
          ${closeBtn}
        `,
        bodyHtml: `
          <div class="person-org-strip">
            <div class="row-controls" style="justify-content:space-between;align-items:baseline;">
              <span class="kpi-num">${esc(bigVal)}</span>
              <span class="row-sub">${esc(subVal)}</span>
            </div>
            <div class="kpi-bar"><div class="kpi-fill" style="inline-size:${pct}%"></div></div>
            <p class="row-sub" style="margin-block-start:4px;">${esc(desc)}</p>
          </div>
          ${detailHtml}
        `,
        footerHtml: `<button type="button" class="capsule-btn primary" data-action="close-modal">${esc(t("done"))}</button>`,
        footerEnd: true
      });
      if (!dialog.open) dialog.showModal();
      return;
    }

    // (Zone / Shift Multi-Choice People Picker is unified in section 5 above)

    // 17. New-Year eClass CSV Rollover Import Sheet (#B6)
    if (modal.type === "csv-import") {
      const d = modal.data || { raw: "", mode: "replace" };
      const parsed = parseEclassCsv(d.raw);
      const mode = d.mode || "replace";
      const currentStudentCount = (state.draft && state.draft.members) ? state.draft.members.length : state.members.length;
      dialogStage.innerHTML = renderSheetShell({
        headerHtml: `
          <h1 id="dialog-title" class="dialog-title">${esc(t("importCsvTitle"))}</h1>
          ${closeBtn}
        `,
        bodyHtml: `
          <div class="row-controls" style="flex-wrap:wrap;gap:8px;">
            <label class="ed-flat-add-btn" style="cursor:pointer;">
              ${ICONS.sheet}<span>${esc(t("uploadCsvFile"))}</span>
              <input id="csv-file-input" type="file" accept=".csv,text/csv,text/plain" style="display:none;">
            </label>
            <button type="button" class="ed-flat-add-btn" data-action="csv-load-sample">
              ${ICONS.doc}<span>${esc(t("loadSampleCsv"))}</span>
            </button>
          </div>
          <textarea id="csv-raw-input" class="field-textarea tall" data-modal-search="raw" placeholder="${esc(t("pasteCsvPh"))}" aria-label="${esc(t("importCsvTitle"))}">${esc(d.raw || "")}</textarea>
          <div class="csv-preview-box">
            <strong>${esc(parsed.length ? t("csvPreviewCount", { n: parsed.length }) : t("csvNoRows"))}</strong>
            ${parsed.slice(0, 5).map((st) => `
              <div class="csv-preview-row">
                <span>${esc(st.id)}</span>
                <span>${esc(st.name)}</span>
              </div>
            `).join("")}
          </div>
          <div class="segmented" role="radiogroup" aria-label="${esc(t("importCsvTitle"))}">
            <button type="button" role="radio" aria-checked="${mode === "replace"}" class="seg-item ${mode === "replace" ? "active" : ""}" data-action="csv-set-mode" data-mode="replace">${esc(t("replacePrevStudents"))}</button>
            <button type="button" role="radio" aria-checked="${mode === "merge"}" class="seg-item ${mode === "merge" ? "active" : ""}" data-action="csv-set-mode" data-mode="merge">${esc(t("mergeStudents"))}</button>
          </div>
        `,
        footerHtml: `
          ${currentStudentCount > 0 ? `<button type="button" class="capsule-btn danger" data-action="csv-clear-all-students">${ICONS.trash}<span>${esc(t("clearAllStudents"))}</span></button>` : `<span></span>`}
          <button type="button" class="capsule-btn primary" data-action="csv-confirm-import" ${parsed.length ? "" : "disabled"}>${esc(t("importCsv"))}</button>
        `
      });
      if (!dialog.open) dialog.showModal();
      if (activeId === "csv-raw-input") {
        const inp = document.getElementById("csv-raw-input");
        if (inp) {
          inp.focus();
          if (selPos !== null) inp.setSelectionRange(selPos, selPos);
        }
      }
    }
  }

  // ===== DETERMINISTIC POPOVER ANCHORING (ZERO ANCHOR DRIFT, CLIPPING, OR MOBILE OVERFLOW) =====

  const MOBILE_SHEET_POPOVER_IDS = new Set([
    "account-menu",
    "smart-filter-popover",
    "dialog-smart-filter-popover",
    "people-filter-popover"
  ]);

  function isMobileSheetPopover(popoverEl) {
    if (!popoverEl) return false;
    return window.innerWidth <= 640 && MOBILE_SHEET_POPOVER_IDS.has(popoverEl.id);
  }

  function resolveVisiblePopoverTrigger(popoverEl, triggerEl) {
    if (triggerEl && document.contains(triggerEl)) {
      const r = triggerEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return triggerEl;
    }
    if (popoverEl && popoverEl.id) {
      const candidates = document.querySelectorAll(`[popovertarget="${popoverEl.id}"]`);
      for (const el of candidates) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return el;
      }
    }
    return triggerEl;
  }

  function getPopoverExpectedWidth(popoverEl, maxW) {
    const rectW = popoverEl.getBoundingClientRect().width || 0;
    const offsetW = popoverEl.offsetWidth || 0;
    const cssW = parseFloat(getComputedStyle(popoverEl).inlineSize) || 0;
    const idFallback = popoverEl.id === "account-menu"
      ? 276
      : popoverEl.classList.contains("smart-filter-popover")
        ? 312
        : popoverEl.id === "people-filter-popover"
          ? 224
          : popoverEl.id === "attendance-popover"
            ? 176
            : 244;
    const rawW = rectW > 20 ? rectW : (offsetW > 20 ? offsetW : (cssW > 20 ? cssW : idFallback));
    return Math.min(rawW, maxW);
  }

  function positionPopoverToTrigger(popoverEl, triggerEl) {
    if (!popoverEl) return;
    if (isMobileSheetPopover(popoverEl)) {
      popoverEl.style.inset = "";
      popoverEl.style.top = "";
      popoverEl.style.left = "";
      popoverEl.style.margin = "";
      return;
    }
    const trigger = resolveVisiblePopoverTrigger(popoverEl, triggerEl);
    if (!trigger || !document.contains(trigger)) return;
    const align = trigger.dataset.popoverAlign || "end";
    popoverEl.dataset.anchorAlign = align;

    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const rect = trigger.getBoundingClientRect();
    const edgePad = 12;
    const maxW = Math.max(160, vw - edgePad * 2);
    const popWidth = getPopoverExpectedWidth(popoverEl, maxW);
    const measuredH = popoverEl.getBoundingClientRect().height || popoverEl.offsetHeight || 0;
    const popHeight = measuredH > 20 ? measuredH : 260;

    let left = align === "start" ? rect.left : (rect.right - popWidth);
    left = Math.max(edgePad, Math.min(left, vw - popWidth - edgePad));

    const spaceBelow = vh - rect.bottom - edgePad;
    const spaceAbove = rect.top - edgePad;
    let top;
    if (spaceBelow >= popHeight || spaceBelow >= spaceAbove) {
      top = Math.min(rect.bottom + 8, Math.max(edgePad, vh - popHeight - edgePad));
    } else {
      top = Math.max(edgePad, rect.top - popHeight - 8);
    }

    popoverEl.style.inset = "auto";
    popoverEl.style.top = `${Math.round(top)}px`;
    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.style.margin = "0";
  }

  function getSmartFilterTarget(scope) {
    if (scope === "modal" && state.modal && state.modal.data) {
      if (!state.modal.data.filters) state.modal.data.filters = defaultSmartFilters();
      return { filters: state.modal.data.filters, includeTeam: true, isModal: true };
    }
    if (!state.memberFilters) state.memberFilters = defaultSmartFilters();
    return { filters: state.memberFilters, includeTeam: false, isModal: false };
  }

  function getSmartFilterPopoverEl(scope) {
    if (scope === "modal") {
      return document.getElementById("dialog-smart-filter-popover") || document.getElementById("smart-filter-popover");
    }
    return document.getElementById("smart-filter-popover");
  }

  function getHigSelectPopoverEl(isModalTarget) {
    if (isModalTarget) {
      return document.getElementById("dialog-hig-select-popover") || document.getElementById("hig-select-popover");
    }
    return document.getElementById("hig-select-popover");
  }

  function syncOpenSmartFilterPopover(reposition = false) {
    if (!state.smartFilterCtx) return;
    const { scope } = state.smartFilterCtx;
    const pop = getSmartFilterPopoverEl(scope);
    if (!pop || !pop.matches(":popover-open")) return;
    const ctx = getSmartFilterTarget(scope);
    const flt = ctx.filters || defaultSmartFilters();
    const activeCount = countActiveSmartFilters(flt, ctx.includeTeam);

    // Update active state in place so segmented pills & buttons transition smoothly without blinking
    const opts = pop.querySelectorAll('[data-action="set-smart-filter"]');
    if (opts.length) {
      opts.forEach((btn) => {
        const k = btn.dataset.filterKey || "";
        const v = btn.dataset.filterVal || "";
        const cur = k === "team" ? (flt.team || "All") : (flt[k] || (k === "sort" ? "default" : "all"));
        const isAct = cur === v;
        btn.classList.toggle("active", isAct);
        if (btn.getAttribute("role") === "radio") {
          btn.setAttribute("aria-checked", String(isAct));
        }
      });
      const matchPill = pop.querySelector(".sf-match-pill");
      if (matchPill) {
        const matchCount = computeSmartFilterMatchCount(flt, scope, ctx.includeTeam);
        matchPill.textContent = t("filterMatchesCount", { n: matchCount });
      }
      const head = pop.querySelector(".sf-head");
      if (head) {
        let resetBtn = head.querySelector(".sf-reset-btn");
        if (activeCount > 0 && !resetBtn) {
          resetBtn = document.createElement("button");
          resetBtn.type = "button";
          resetBtn.className = "sf-reset-btn";
          resetBtn.dataset.action = "reset-smart-filters";
          resetBtn.dataset.filterScope = scope;
          resetBtn.textContent = t("clearFilters");
          head.appendChild(resetBtn);
        } else if (activeCount === 0 && resetBtn) {
          resetBtn.remove();
        }
      }
    } else {
      pop.innerHTML = renderSmartFilterPopoverContent(flt, scope, ctx.includeTeam);
    }
    if (reposition) {
      const trigger = document.querySelector(`[data-action="open-smart-filter"][data-filter-scope="${scope}"]`);
      if (trigger) positionPopoverToTrigger(pop, trigger);
    }
  }

  function dismissInfoToast() {
    if (!state.lastUndo) {
      clearTimeout(state.toastTimer);
      const el = document.getElementById("toast");
      if (el) {
        el.classList.remove("show");
        try {
          if (typeof el.hidePopover === "function" && el.matches(":popover-open")) el.hidePopover();
        } catch {}
      }
    }
  }

  function bindPopoverListeners() {
    ["account-menu", "page-menu", "people-filter-popover", "create-menu", "dup-template-popover"].forEach((id) => {
      const pop = document.getElementById(id);
      if (!pop || pop.dataset.boundToggle) return;
      pop.dataset.boundToggle = "1";
      const syncPos = (src) => {
        const trigger = src || state.lastPopoverTriggers[id] || document.querySelector(`[popovertarget="${id}"]`);
        positionPopoverToTrigger(pop, trigger);
      };
      pop.addEventListener("beforetoggle", (e) => {
        if (e.newState === "open") {
          syncPos(e.source);
          queueMicrotask(() => {
            if (pop.matches(":popover-open")) syncPos(e.source);
          });
        }
      });
      pop.addEventListener("toggle", (e) => {
        if (e.newState === "open") {
          syncPos(e.source);
          requestAnimationFrame(() => {
            if (pop.matches(":popover-open")) syncPos(e.source);
          });
        }
      });
    });
  }

  function syncScrollChrome() {
    const pageScroll = document.querySelector(".detail-pane .page-scroll");
    const pageBar = document.querySelector(".detail-pane .page-bar");
    const pageEdge = document.querySelector(".detail-pane > .scroll-edge-top");
    if (pageScroll && pageBar) {
      const scrolled = pageScroll.scrollTop > 8;
      pageBar.classList.toggle("is-scrolled", scrolled);
      pageBar.classList.toggle("is-scrolled-title", pageScroll.scrollTop > 36);
      if (pageEdge) pageEdge.classList.toggle("is-scrolled", scrolled);
    }

    const masterScroll = document.querySelector(".master-pane .master-scroll");
    const masterBar = document.querySelector(".master-pane .master-bar");
    const masterEdge = document.querySelector(".master-pane > .scroll-edge-top");
    if (masterScroll && masterBar) {
      const scrolled = masterScroll.scrollTop > 8;
      masterBar.classList.toggle("is-scrolled", scrolled);
      if (masterEdge) masterEdge.classList.toggle("is-scrolled", scrolled);
    }
  }

  function bindScrollListeners() {
    const pageScroll = document.querySelector(".detail-pane .page-scroll");
    if (pageScroll) {
      pageScroll.addEventListener("scroll", syncScrollChrome, { passive: true });
    }
    const masterScroll = document.querySelector(".master-pane .master-scroll");
    if (masterScroll) {
      masterScroll.addEventListener("scroll", syncScrollChrome, { passive: true });
    }
    syncScrollChrome();
  }

  function formatFileSizeBytes(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function attachUploadedFilesToMaterials(fileList, targetList) {
    if (!fileList || !fileList.length || !Array.isArray(targetList)) return 0;
    const files = Array.from(fileList);
    files.forEach((file, idx) => {
      const baseTitle = String(file.name || "").replace(/\.[^.]+$/, "") || file.name || "Untitled";
      let blobUrl = "";
      try { blobUrl = URL.createObjectURL(file); } catch {}
      targetList.push({
        id: `mat-file-${Date.now()}-${idx}-${targetList.length}`,
        kind: "file",
        title: baseTitle,
        fileName: file.name || baseTitle,
        fileSize: file.size || 0,
        url: blobUrl
      });
    });
    if (files.length === 1) {
      showToast(t("toastFileUploaded", { name: files[0].name }));
    } else if (files.length > 1) {
      showToast(t("toastFileUploaded", { name: `${files[0].name} (+${files.length - 1})` }));
    }
    return files.length;
  }

  function autoSizeTextarea(ta) {
    if (!ta || ta.tagName !== "TEXTAREA") return;
    const cs = window.getComputedStyle(ta);
    const minH = parseFloat(cs.minHeight) || 48;
    ta.style.height = "auto";
    const nextH = Math.max(minH, ta.scrollHeight);
    ta.style.height = `${nextH}px`;
  }

  function autoSizeAllTextareas(root = document) {
    root.querySelectorAll("textarea").forEach((ta) => autoSizeTextarea(ta));
  }

  // ===== MAIN RENDER =====

  let lastRenderedMasterHtml = "";

  function render(opts = {}) {
    const app = document.getElementById("app");
    const activeId = document.activeElement ? document.activeElement.id : null;
    const preserveFocusIds = new Set([
      "home-search-mobile", "home-search-desktop", "member-search-input", "help-search-input",
      "intake-host-code", "intake-host-name", "intake-title-input", "intake-venue-input", "intake-drop-input"
    ]);
    const selPos = preserveFocusIds.has(activeId) ? document.activeElement.selectionStart : null;

    if (state.routeMode === "apply" && V28) {
      lastRenderedMasterHtml = "";
      app.classList.add("is-standalone");
      if (!state.intakeDraft) state.intakeDraft = V28.createIntakeDraft({ isTeacher: false, isHost: false });
      app.innerHTML = V28.renderIntakeView({
        state, t, ICONS, I18N, renderAvatar,
        isTeacher: false,
        isStandalone: true,
        hasValidToken: state.applyToken === state.intakeToken,
        renderPageBar, renderBackCircle
      });
      bindIntakeDropEvents();
      autoSizeAllTextareas(app);
      renderModal();
      if (opts.resetScroll) {
        const sc = document.querySelector(".intake-scroll");
        if (sc) sc.scrollTop = 0;
      }
      if (activeId) {
        const inp = document.getElementById(activeId);
        if (inp) { inp.focus(); if (selPos !== null && typeof inp.setSelectionRange === "function") inp.setSelectionRange(selPos, selPos); }
      }
      return;
    }

    app.classList.remove("is-standalone");
    const prevMasterScroll = document.querySelector(".master-pane .master-scroll")?.scrollTop || 0;
    const prevPageScroll = opts.resetScroll ? 0 : (document.querySelector(".detail-pane .page-scroll")?.scrollTop || 0);

    const ev = getCurrentEvent();
    const effectiveScreen = (isDesktop() && state.screen === "home") ? "event" : state.screen;
    const pageMenuItems = getPageMenuItems(ev, effectiveScreen);

    let detailHtml = "";
    if (effectiveScreen === "home") detailHtml = renderHomeScreen();
    else if (effectiveScreen === "event") detailHtml = renderEventScreen(ev);
    else if (effectiveScreen === "brief") detailHtml = renderBriefScreen(ev);
    else if (effectiveScreen === "duty") detailHtml = renderDutyScreen(ev);
    else if (effectiveScreen === "awardees") detailHtml = renderAwardeesScreen(ev);
    else if (effectiveScreen === "guests") detailHtml = renderGuestsScreen(ev);
    else if (effectiveScreen === "script") detailHtml = renderScriptScreen(ev);
    else if (effectiveScreen === "shifts") detailHtml = renderShiftsScreen(ev);
    else if (effectiveScreen === "card") detailHtml = renderCardScreen(ev);
    else if (effectiveScreen === "review") detailHtml = renderDebriefScreen(ev);
    else if (effectiveScreen === "members") detailHtml = renderMembersScreen();
    else if (effectiveScreen === "notices") detailHtml = renderNoticesScreen(ev);
    else if (effectiveScreen === "event-editor") detailHtml = renderEventEditorScreen();
    else if (effectiveScreen === "help") detailHtml = renderHelpScreen();
    else if (effectiveScreen === "intake" && V28) {
      if (!state.intakeDraft) state.intakeDraft = V28.createIntakeDraft({ isTeacher: isTeacher(), isHost: isHostTeacher(), actorCode: getCurrentActorId() });
      detailHtml = V28.renderIntakeView({
        state, t, ICONS, I18N, renderAvatar,
        isTeacher: isTeacher(), isStandalone: false, hasValidToken: true,
        renderPageBar, renderBackCircle
      });
    } else if (effectiveScreen === "pending-review" && V28) {
      const req = state.pendingRequests.find((r) => r.id === state.selectedPendingId) || state.pendingRequests.find((r) => r.status === "PENDING");
      detailHtml = req
        ? V28.renderPendingReviewScreen(req, {
            state, t, ICONS, TEAMS, getTeamColor, sortRosterEntries,
            renderPageBar, renderBackCircle, canManageEvents: canManageEvents(),
            renderAvatar, teamIconFor, formatTeamLabel
          })
        : renderEventScreen(ev);
    }

    const masterHtml = renderDesktopMaster();
    const popoversHtml = `
      ${renderAccountPopover()}
      ${renderPageMenuPopover(pageMenuItems)}
      ${renderCreateMenuPopover()}
      ${renderDupTemplatePopover()}
      ${renderPeopleFilterPopover()}
      ${renderAttendancePopover()}
      ${renderMemberPickerPopover()}
    `;

    const existingDetail = app.querySelector(":scope > main.detail-pane");
    const existingPopovers = app.querySelector(":scope > #app-popovers");
    const existingMaster = app.querySelector(":scope > aside.master-pane");

    if (existingDetail && existingPopovers) {
      // Persistent shell: ONLY replace master-pane when master HTML actually changed (zero sidebar/avatar flash!)
      if (masterHtml !== lastRenderedMasterHtml) {
        if (existingMaster) {
          if (masterHtml) {
            existingMaster.outerHTML = masterHtml;
          } else {
            existingMaster.remove();
          }
        } else if (masterHtml) {
          existingDetail.insertAdjacentHTML("beforebegin", masterHtml);
        }
        lastRenderedMasterHtml = masterHtml;
        const newMasterScroll = document.querySelector(".master-pane .master-scroll");
        if (newMasterScroll) newMasterScroll.scrollTop = prevMasterScroll;
      }
      existingDetail.innerHTML = `<div class="scroll-edge-top" aria-hidden="true"></div>${detailHtml}`;
      existingPopovers.innerHTML = popoversHtml;
    } else {
      app.innerHTML = `
        ${masterHtml}
        <main class="detail-pane">
          <div class="scroll-edge-top" aria-hidden="true"></div>
          ${detailHtml}
        </main>
        <div id="app-popovers" style="display:contents;">${popoversHtml}</div>
      `;
      lastRenderedMasterHtml = masterHtml;
      const masterScrollEl = document.querySelector(".master-pane .master-scroll");
      if (masterScrollEl) masterScrollEl.scrollTop = prevMasterScroll;
    }

    const pageScrollEl = document.querySelector(".detail-pane .page-scroll");
    if (pageScrollEl) pageScrollEl.scrollTop = prevPageScroll;

    bindPopoverListeners();
    bindScrollListeners();
    bindIntakeDropEvents();
    autoSizeAllTextareas(app);
    renderModal();

    if (activeId) {
      const inp = document.getElementById(activeId);
      if (inp) {
        inp.focus();
        if (selPos !== null && typeof inp.setSelectionRange === "function") inp.setSelectionRange(selPos, selPos);
      }
    }
  }

  function closeOpenPopovers() {
    document.querySelectorAll(".float-popover:popover-open").forEach((el) => {
      try { el.hidePopover(); } catch {}
    });
  }

  let intakeParseTimer = null;

  function getV28Api() {
    return {
      state, t, TEAMS, EVENT_PRESETS, DEBRIEF_QUICK_CHIPS, DEMO_NOTICE_SAMPLE,
      SEED_PENDING_REQUESTS, INTAKE_STAFF_TOKEN: state.intakeToken, TMCSS_VENUES, SEED_MEMBERS_BY_ID,
      render, renderModal, showToast, copyText, closeOpenPopovers, openConfirmDialog,
      isDesktop, isTeacher, isHostTeacher, isLead, getCurrentActorId, getCurrentEvent,
      getMember, getTeacher, getRecommendedTeamIds, formatDateRangeMeta, cleanEventTitle,
      inferShiftJobType, getShiftJobTypeMeta, getEventEnabledModules
    };
  }

  async function processIntakeFile(file) {
    if (!file || !state.intakeDraft || !V28) return;
    state.intakeDraft.attachmentName = file.name;
    const extracted = await V28.extractFileText(file);
    if (extracted.isScan || !extracted.text) {
      state.intakeDraft.parseState = "scan";
      state.intakeDraft.parsedCount = 0;
    } else {
      state.intakeDraft.rawNotice = extracted.text;
      const res = V28.applyParsedToDraft(state.intakeDraft, extracted.text, TMCSS_VENUES);
      state.intakePulseFields = res.filledKeys || [];
      setTimeout(() => { state.intakePulseFields = []; }, 1300);
    }
    render();
  }

  function bindIntakeDropEvents() {
    const well = document.getElementById("intake-drop-well");
    if (well && !well.dataset.dropBound) {
      well.dataset.dropBound = "1";
      well.addEventListener("dragover", (e) => {
        e.preventDefault();
        well.classList.add("is-dragover");
      });
      well.addEventListener("dragleave", () => {
        well.classList.remove("is-dragover");
      });
      well.addEventListener("drop", (e) => {
        e.preventDefault();
        well.classList.remove("is-dragover");
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) processIntakeFile(file);
      });
    }

    document.querySelectorAll("[data-mat-drop-target]").forEach((zone) => {
      if (zone.dataset.matDropBound) return;
      zone.dataset.matDropBound = "1";
      const kind = zone.dataset.matDropTarget;
      zone.addEventListener("dragover", (e) => {
        e.preventDefault();
        zone.classList.add("is-dragover");
      });
      zone.addEventListener("dragleave", () => {
        zone.classList.remove("is-dragover");
      });
      zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("is-dragover");
        const files = e.dataTransfer && e.dataTransfer.files;
        if (!files || !files.length) return;
        if (kind === "intake" && state.intakeDraft) {
          if (!Array.isArray(state.intakeDraft.materials)) state.intakeDraft.materials = [];
          if (attachUploadedFilesToMaterials(files, state.intakeDraft.materials)) render();
        } else if (kind === "editor" && state.eventEditor) {
          if (!Array.isArray(state.eventEditor.materials)) state.eventEditor.materials = [];
          if (attachUploadedFilesToMaterials(files, state.eventEditor.materials)) render();
        }
      });
    });
  }

  // ===== EVENT DELEGATION =====

  document.addEventListener("click", (e) => {
    const popBtn = e.target.closest("[popovertarget]");
    if (popBtn) {
      const popId = popBtn.getAttribute("popovertarget");
      state.lastPopoverTriggers[popId] = popBtn;
    }
  }, true);

  document.addEventListener("click", (e) => {
    const target = e.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;

    if (V28 && V28.handleAction(action, target, getV28Api())) {
      return;
    }

    if (action === "open-attendance-menu") {
      e.stopPropagation();
      const nextTarget = {
        kind: target.dataset.attKind,
        teamIdx: target.dataset.attTeam !== undefined ? Number(target.dataset.attTeam) : -1,
        memberId: target.dataset.attMember || "",
        coreIdx: target.dataset.attCoreIdx !== undefined ? Number(target.dataset.attCoreIdx) : -1,
        currentStatus: target.dataset.attCurrent || "attended"
      };
      const pop = document.getElementById("attendance-popover");
      if (pop) {
        const isOpen = pop.matches(":popover-open");
        const prev = state.attendanceTarget;
        const isSame = isOpen && prev &&
          prev.kind === nextTarget.kind &&
          prev.teamIdx === nextTarget.teamIdx &&
          prev.memberId === nextTarget.memberId &&
          prev.coreIdx === nextTarget.coreIdx;
        if (isOpen) {
          try { pop.hidePopover(); } catch {}
        }
        if (isSame) {
          state.attendanceTarget = null;
          return;
        }
        state.attendanceTarget = nextTarget;
        pop.innerHTML = ATTENDANCE_OPTIONS.map((opt) => {
          const isCurrent = opt.value === nextTarget.currentStatus;
          const lbl = I18N ? I18N.fmtAttendanceLabel(opt.value) : opt.label;
          return `
            <button type="button" class="menu-item ${isCurrent ? "active" : ""}" data-action="pick-attendance-status" data-status="${opt.value}">
              <span class="menu-item-lead">
                <span class="status-icon-badge ${opt.tone}" style="inline-size:26px;block-size:26px;">${ICONS[opt.icon]}</span>
                <span>${esc(lbl)}</span>
              </span>
              ${isCurrent ? ICONS.check : ""}
            </button>
          `;
        }).join("");
        const rect = target.getBoundingClientRect();
        const popW = 176;
        const popH = 212;
        const left = Math.max(16, Math.min(rect.right - popW, window.innerWidth - popW - 16));
        const top = (rect.bottom + popH + 16 > window.innerHeight)
          ? Math.max(16, rect.top - popH - 6)
          : (rect.bottom + 6);
        pop.style.inset = "auto";
        pop.style.top = `${Math.round(top)}px`;
        pop.style.left = `${Math.round(left)}px`;
        pop.style.margin = "0";
        try { pop.showPopover(); } catch {}
      }
      return;
    }

    if (action === "pick-attendance-status" && state.attendanceTarget) {
      const nextStatus = target.dataset.status;
      const tInfo = state.attendanceTarget;
      closeOpenPopovers();
      const ev = getCurrentEvent();
      if (tInfo.kind === "duty" && ev && ev.dutyTeams && ev.dutyTeams[tInfo.teamIdx]) {
        const entry = ev.dutyTeams[tInfo.teamIdx].members.find((m) => m.id === tInfo.memberId);
        if (entry) {
          const prev = entry.status;
          entry.status = nextStatus;
          dispatchBackend({
            type: "MARK_ATTENDANCE",
            actorId: getCurrentActorId(),
            eventId: ev.id,
            sessionId: ev.dayShifts ? state.infoDayShiftId : "main",
            targetMemberId: entry.id,
            status: mapUiStatusToEngine(nextStatus)
          });
          render();
          const mem = getMember(entry.id);
          const opt = ATTENDANCE_OPTIONS.find((o) => o.value === nextStatus);
          showToast(`${mem ? mem.name : entry.id}: ${opt ? opt.label : nextStatus}`, () => {
            entry.status = prev;
            dispatchBackend({
              type: "MARK_ATTENDANCE",
              actorId: getCurrentActorId(),
              eventId: ev.id,
              sessionId: ev.dayShifts ? state.infoDayShiftId : "main",
              targetMemberId: entry.id,
              status: mapUiStatusToEngine(prev)
            });
            render();
          });
        }
      } else if (tInfo.kind === "core" && ev && ev.corePosts && ev.corePosts[tInfo.coreIdx]) {
        const post = ev.corePosts[tInfo.coreIdx];
        const prev = post.status;
        post.status = nextStatus;
        dispatchBackend({
          type: "MARK_ATTENDANCE",
          actorId: getCurrentActorId(),
          eventId: ev.id,
          sessionId: "main",
          targetMemberId: post.id,
          status: mapUiStatusToEngine(nextStatus)
        });
        render();
        const opt = ATTENDANCE_OPTIONS.find((o) => o.value === nextStatus);
        showToast(`${post.id}: ${opt ? opt.label : nextStatus}`, () => {
          post.status = prev;
          render();
        });
      }
      state.attendanceTarget = null;
      return;
    }

    if (action === "switch-persona") {
      closeOpenPopovers();
      state.persona = target.dataset.persona;
      if (target.dataset.colead) state.coLeadIdentity = target.dataset.colead;
      state.editMode = null;
      state.draft = null;
      state.eventEditor = null;
      state.debriefTab = "my";
      state.debriefStep = 1;
      state.dismissedGateKey = "";
      if (isMember()) {
        const curEv = getCurrentEvent();
        const actorId = getCurrentActorId();
        if (!curEv || !getEventRosterIds(curEv).includes(actorId)) {
          state.selectedEventId = getMemberPreferredEventId(actorId);
        }
      }
      syncClockForEvent(state.selectedEventId);
      state.screen = isDesktop() ? "event" : "home";
      render({ resetScroll: true });
      showToast(`Switched to ${getCurrentPersonaObj().name}`, null, "info");
      checkProactiveGates(true);
      return;
    }

    // #11 Demo Clock Preset Switcher (Pre | T-15m | T+10m | Post)
    if (action === "set-demo-clock") {
      const preset = target.dataset.preset || "before";
      closeOpenPopovers();
      state.clockPreset = preset;
      state.dismissedGateKey = "";
      const b = getBackend();
      let targetEvId = state.selectedEventId || "ev-assembly-1123";
      if (isMember() && (state.screen === "home" || !getEventRosterIds(getCurrentEvent() || {}).includes(getCurrentActorId()))) {
        targetEvId = getMemberPreferredEventId(getCurrentActorId());
        if (state.screen === "home") state.selectedEventId = targetEvId;
      }
      if (b) {
        b.setSimulatedClock(preset, targetEvId);
      }
      const ev = getCurrentEvent();
      if (ev && state.screen === "review" && !getEventDebriefAccess(ev).visible) {
        state.screen = "event";
      }
      render();
      const labels = {
        before: "Demo time: Before Event",
        "roll-call": "Demo time: T-15m Roll-Call",
        escalation: "Demo time: T+10m Escalation",
        after: "Demo time: After Event"
      };
      showToast(labels[preset] || "Updated demo time", null, "info");
      checkProactiveGates(true);
      return;
    }

    // v2.6 #8 Reactive Language Switcher (Auto | EN | 繁中)
    if (action === "set-lang-pref") {
      const lang = target.dataset.lang || "auto";
      if (I18N) I18N.setLangPref(lang);
      render();
      return;
    }

    // v2.6 #7 Help Guide & Applications Sheet
    if (action === "open-help") {
      closeOpenPopovers();
      dismissInfoToast();
      state.editMode = null;
      state.draft = null;
      state.eventEditor = null;
      state.screen = "help";
      render({ resetScroll: true });
      return;
    }

    if (action === "open-smart-filter") {
      e.stopPropagation();
      const scope = target.dataset.filterScope || "members";
      const pop = getSmartFilterPopoverEl(scope);
      if (!pop) return;
      const isOpen = pop.matches(":popover-open");
      const isSame = isOpen && state.smartFilterCtx && state.smartFilterCtx.scope === scope;
      if (isOpen) { try { pop.hidePopover(); } catch {} }
      if (isSame) {
        state.smartFilterCtx = null;
        return;
      }
      const ctx = getSmartFilterTarget(scope);
      state.smartFilterCtx = { scope, includeTeam: ctx.includeTeam };
      pop.innerHTML = renderSmartFilterPopoverContent(ctx.filters, scope, ctx.includeTeam);
      try { pop.showPopover(); } catch {}
      positionPopoverToTrigger(pop, target);
      requestAnimationFrame(() => {
        if (pop.matches(":popover-open")) positionPopoverToTrigger(pop, target);
      });
      return;
    }

    if (action === "set-smart-filter") {
      e.stopPropagation();
      const scope = target.dataset.filterScope || "members";
      const key = target.dataset.filterKey || "";
      const val = target.dataset.filterVal || "all";
      if (!key) return;
      const ctx = getSmartFilterTarget(scope);
      ctx.filters[key] = val;
      if (ctx.isModal) updateUnifiedPickerListInPlace();
      else render();
      syncOpenSmartFilterPopover();
      return;
    }

    if (action === "clear-smart-filter-key") {
      e.stopPropagation();
      const scope = target.dataset.filterScope || "members";
      const key = target.dataset.filterKey || "";
      if (!key) return;
      const ctx = getSmartFilterTarget(scope);
      ctx.filters[key] = key === "team" ? "All" : (key === "sort" ? "default" : "all");
      if (ctx.isModal) updateUnifiedPickerListInPlace();
      else render();
      syncOpenSmartFilterPopover();
      return;
    }

    if (action === "reset-smart-filters") {
      e.stopPropagation();
      const scope = target.dataset.filterScope || "members";
      if (scope === "modal" && state.modal && state.modal.data) {
        state.modal.data.filters = defaultSmartFilters();
        updateUnifiedPickerListInPlace();
      } else {
        state.memberFilters = defaultSmartFilters();
        render();
      }
      syncOpenSmartFilterPopover();
      return;
    }

    if (action === "open-hig-select") {
      e.stopPropagation();
      const kind = target.dataset.selectKind || "";
      const isModalKind = kind === "modal-round" || kind === "modal-team" || kind === "modal-contact";
      const pop = getHigSelectPopoverEl(isModalKind);
      if (!pop || !kind) return;
      const isOpen = pop.matches(":popover-open");
      const prev = state.higSelectTarget;
      const extraIdx = target.dataset.shiftIdx ?? target.dataset.blockIdx ?? "";
      const isSame = isOpen && prev && prev.kind === kind && String(prev.extraIdx ?? "") === String(extraIdx);
      if (isOpen) { try { pop.hidePopover(); } catch {} }
      if (isSame) {
        state.higSelectTarget = null;
        return;
      }
      let currentValue = "";
      let options = [];
      let isModalTarget = false;
      const loc = (I18N && typeof I18N.resolveLocale === "function") ? I18N.resolveLocale() : "en";

      if (kind === "ed-shift-job" && state.eventEditor && Array.isArray(state.eventEditor.shifts)) {
        const sIdx = Number(target.dataset.shiftIdx);
        const sh = state.eventEditor.shifts[sIdx];
        if (!sh) return;
        currentValue = sh.jobType || "reception";
        options = SHIFT_JOB_TYPES.map((jt) => ({
          value: jt.id,
          label: I18N ? I18N.fmtJobTypeLabel(jt.id) : jt.label,
          dotColor: jt.color
        }));
      } else if (kind === "debrief-nominee") {
        const ev = getCurrentEvent();
        const opts = ev ? getNomineeOptionsForEvent(ev) : [];
        currentValue = state.checkout.nomineeId || "";
        options = opts.map((m) => ({ value: m.id, label: `${m.id} ${m.name}` }));
      } else if (kind === "intake-host-title" && state.intakeDraft) {
        currentValue = state.intakeDraft.hostTitle || "老師";
        options = [
          { value: "老師", label: t("teacherTitleTeacher") },
          { value: "副校長", label: t("teacherTitleVp") },
          { value: "校長", label: t("teacherTitlePrincipal") }
        ];
      } else if (kind === "intake-venue" && state.intakeDraft && V28) {
        currentValue = V28.canonicalVenue(state.intakeDraft.venue || "");
        const baseVenues = ["下禮堂", "禮堂", "操場", "106 室", "圖書館", "有蓋操場"];
        options = baseVenues.map((v) => ({ value: v, label: V28.formatVenue(v, loc) }));
      } else if (kind === "script-speaker" && state.draft && Array.isArray(state.draft.blocks)) {
        const bIdx = Number(target.dataset.blockIdx);
        const blk = state.draft.blocks[bIdx];
        if (!blk) return;
        const ev = getCurrentEvent();
        const activeMcIds = ev ? getActiveMcIds(ev) : [];
        currentValue = blk.speakerId || "";
        options = [
          { value: "", label: t("speakerAuto") },
          ...activeMcIds.map((mcId) => {
            const m = getMember(mcId);
            return { value: mcId, label: m ? m.name : mcId };
          })
        ];
      } else if (kind === "zone-contact" && state.draft) {
        const leaderChoices = sortRosterEntries(state.members.filter((m) => m.adminRole === "Event Lead" || m.adminRole === "Co-Lead"));
        currentValue = state.draft.contactId || "";
        options = [
          { value: "", label: "—" },
          ...leaderChoices.map((m) => ({ value: m.id, label: `${m.id} ${m.name}` }))
        ];
      } else if (kind === "modal-round" && state.modal && state.draft) {
        isModalTarget = true;
        const rounds = state.draft.awardRounds || [];
        currentValue = String(state.modal.data.roundIdx ?? 0);
        options = rounds.length
          ? rounds.map((r, idx) => ({ value: String(idx), label: r.title || t("roundN", { n: idx + 1 }) }))
          : [{ value: "-1", label: t("newRound1") }];
      } else if (kind === "modal-team" && state.modal && state.draft) {
        isModalTarget = true;
        const available = TEAMS.filter((tm) => !state.draft.dutyTeams.some((et) => et.teamId === tm.id || displayTeamName(et.teamName, et.teamId) === tm.name));
        currentValue = state.modal.data.teamId || "";
        options = available.map((tm) => ({ value: tm.id, label: formatTeamLabel(tm.name), icon: teamIconFor(tm.name) }));
      } else if (kind === "modal-contact" && state.modal) {
        isModalTarget = true;
        const leads = sortRosterEntries(state.members.filter((m) => m.adminRole === "Event Lead" || m.adminRole === "Co-Lead"));
        currentValue = state.modal.data.contactId || "";
        options = leads.map((m) => ({ value: m.id, label: `${m.id} ${m.name}` }));
      }
      if (!options.length) return;

      state.higSelectTarget = { kind, extraIdx, isModalTarget };
      pop.innerHTML = options.map((opt) => {
        const isCurrent = String(opt.value) === String(currentValue);
        const dotHtml = opt.dotColor ? `<span class="shift-job-dot" style="background-color:${esc(opt.dotColor)};" aria-hidden="true"></span>` : (opt.icon || "");
        return `
          <button type="button" class="menu-item ${isCurrent ? "active" : ""}" data-action="pick-hig-select" data-value="${esc(opt.value)}">
            <span class="menu-item-lead">
              ${dotHtml}
              <span>${esc(opt.label)}</span>
            </span>
            ${isCurrent ? ICONS.check : ""}
          </button>
        `;
      }).join("");
      const rect = target.getBoundingClientRect();
      const minW = Math.max(172, Math.min(280, Math.round(rect.width)));
      pop.style.inset = "auto";
      pop.style.minInlineSize = `${minW}px`;
      pop.style.margin = "0";
      try { pop.showPopover(); } catch {}
      const actualW = Math.max(minW, pop.offsetWidth || minW);
      const actualH = pop.offsetHeight || Math.min(320, options.length * 40 + 16);
      let left = rect.left;
      if (left + actualW > window.innerWidth - 12) left = rect.right - actualW;
      left = Math.max(12, Math.min(left, window.innerWidth - actualW - 12));
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const top = spaceBelow >= actualH ? rect.bottom + 6 : Math.max(12, rect.top - actualH - 6);
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
      return;
    }

    if (action === "pick-hig-select" && state.higSelectTarget) {
      e.stopPropagation();
      const { kind, extraIdx, isModalTarget } = state.higSelectTarget;
      const val = target.dataset.value ?? "";
      const pop = getHigSelectPopoverEl(isModalTarget);
      if (pop && pop.matches(":popover-open")) { try { pop.hidePopover(); } catch {} }
      state.higSelectTarget = null;

      if (kind === "ed-shift-job" && state.eventEditor && state.eventEditor.shifts[Number(extraIdx)]) {
        state.eventEditor.shifts[Number(extraIdx)].jobType = val;
        render();
      } else if (kind === "debrief-nominee") {
        state.checkout.nomineeId = val;
        render();
      } else if (kind === "intake-host-title" && state.intakeDraft) {
        state.intakeDraft.hostTitle = val;
        render();
      } else if (kind === "intake-venue" && state.intakeDraft && V28) {
        state.intakeDraft.venue = V28.canonicalVenue(val);
        render();
      } else if (kind === "script-speaker" && state.draft && state.draft.blocks[Number(extraIdx)]) {
        state.draft.blocks[Number(extraIdx)].speakerId = val;
        render();
      } else if (kind === "zone-contact" && state.draft) {
        state.draft.contactId = val;
        render();
      } else if (kind === "modal-round" && state.modal && state.modal.data) {
        state.modal.data.roundIdx = Number(val);
        renderModal();
      } else if (kind === "modal-team" && state.modal && state.modal.data) {
        state.modal.data.teamId = val;
        renderModal();
      } else if (kind === "modal-contact" && state.modal && state.modal.data) {
        state.modal.data.contactId = val;
        renderModal();
      } else if (isModalTarget) {
        renderModal();
      }
      return;
    }

    if (action === "open-notifications-sheet") {
      closeOpenPopovers();
      state.sheetStack = [];
      state.modal = { type: "notifications", data: {} };
      renderModal();
      return;
    }

    if (action === "notif-set-platform") {
      state.pushPlatform = target.dataset.platform === "ios" ? "ios" : "other";
      renderModal();
      return;
    }

    if (action === "notif-enable") {
      state.pushEnabled = true;
      try { window.localStorage.setItem("ca-push-enabled", "1"); } catch {}
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        try { Notification.requestPermission().catch(() => {}); } catch {}
      }
      render();
      renderModal();
      showToast(t("notifEnabledToast"));
      return;
    }

    if (action === "notif-disable") {
      state.pushEnabled = false;
      try { window.localStorage.setItem("ca-push-enabled", "0"); } catch {}
      render();
      renderModal();
      showToast(t("notifDisabledToast"));
      return;
    }

    if (action === "notif-send-test") {
      const targetEv = state.events.find((ev) => ev.id === "ev-infoday-1120") || state.events[0];
      const useCard = Boolean(targetEv && targetEv.id === "ev-infoday-1120");
      const title = useCard ? t("notifDemoTitle") : t("notifDemoRollCallTitle");
      const body = useCard ? t("notifDemoBody") : t("notifDemoRollCallBody");
      const navTarget = useCard
        ? { eventId: "ev-infoday-1120", screen: "card", zoneId: "id-sat-am-1" }
        : { eventId: targetEv ? targetEv.id : "ev-assembly-1123", screen: "event" };
      // Dismiss the settings sheet first so the top-layer push banner is immediately tappable (not inert behind modal dialog)
      state.modal = null;
      state.sheetStack = [];
      const dlg = document.getElementById("app-dialog");
      if (dlg && dlg.open) dlg.close();
      showSimulatedPushBanner({ title, body, navTarget });
      if (typeof Notification !== "undefined" && Notification.permission === "granted" && navigator.serviceWorker && navigator.serviceWorker.controller) {
        try {
          navigator.serviceWorker.controller.postMessage({
            type: "SHOW_DEMO_NOTIFICATION",
            title,
            body,
            navigate: `?event=${encodeURIComponent(navTarget.eventId)}&screen=${encodeURIComponent(navTarget.screen)}${navTarget.zoneId ? `&zone=${encodeURIComponent(navTarget.zoneId)}` : ""}`
          });
        } catch {}
      }
      return;
    }

    if (action === "open-push-deeplink") {
      const nav = state.pushBanner && state.pushBanner.navTarget;
      hideSimulatedPushBanner();
      if (nav && nav.eventId) {
        state.modal = null;
        state.sheetStack = [];
        const dlg = document.getElementById("app-dialog");
        if (dlg && dlg.open) dlg.close();
        state.selectedEventId = nav.eventId;
        if (nav.zoneId) state.selectedCardZoneId = nav.zoneId;
        state.screen = nav.screen || "event";
        render({ resetScroll: true });
      }
      return;
    }

    if (action === "open-applications-sheet") {
      closeOpenPopovers();
      state.sheetStack = [];
      state.modal = { type: "applications", data: { token: state.intakeToken || INTAKE_STAFF_TOKEN } };
      renderModal();
      return;
    }

    if (action === "modal-copy-request-link" && state.modal && state.modal.type === "applications") {
      const shareUrl = `https://ca.tmcss.edu.hk/apply?staff=${state.intakeToken || INTAKE_STAFF_TOKEN}`;
      copyText(shareUrl, t("requestPageLinkLabel"), "request-page-link");
      renderModal();
      return;
    }

    if (action === "modal-rotate-token" && state.modal && state.modal.type === "applications") {
      const nextToken = String(state.modal.data.token || "").trim().replace(/[^A-Za-z0-9_-]/g, "");
      if (nextToken.length < 4 || nextToken.length > 12) {
        showToast(t("toastInvalidToken"), null, "warn");
        return;
      }
      state.intakeToken = nextToken;
      state.modal.data.token = nextToken;
      render();
      showToast(t("toastTokenUpdated", { token: nextToken }));
      return;
    }

    if (action === "modal-open-request-page" && state.modal && state.modal.type === "applications") {
      state.modal = null;
      state.editMode = null;
      state.draft = null;
      state.eventEditor = null;
      state.intakeReceipt = null;
      if (V28) {
        state.intakeDraft = V28.createIntakeDraft({ isTeacher: isTeacher(), isHost: isHostTeacher(), actorCode: getCurrentActorId() });
        state.intakeInitialJson = JSON.stringify(state.intakeDraft);
      }
      state.screen = "intake";
      render({ resetScroll: true });
      return;
    }

    if (action === "open-member-picker" && state.editMode === "members" && state.draft) {
      const kind = target.dataset.pickerKind || "";
      const memberId = target.dataset.memberId || "";
      const pop = document.getElementById("member-picker-popover");
      if (!pop || target.disabled) return;
      const isOpen = pop.matches(":popover-open");
      const prev = state.memberPickerTarget;
      const isSame = isOpen && prev && prev.kind === kind && prev.memberId === memberId;
      if (isOpen) { try { pop.hidePopover(); } catch {} }
      if (isSame) {
        state.memberPickerTarget = null;
        return;
      }
      const teamNames = ["主席", ...TEAMS.map((tm) => tm.name)];
      let currentValue = "";
      let options = [];
      if (kind === "member-team" || kind === "new-student-team" || kind === "toplace-team") {
        if (kind === "member-team") {
          const m = state.draft.members.find((x) => x.id === memberId);
          currentValue = m ? m.team : "";
        } else if (kind === "new-student-team") {
          currentValue = (state.draft.newStudent && state.draft.newStudent.team) || TEAMS[0].name;
        }
        options = teamNames.map((tn) => ({
          value: tn,
          label: formatTeamLabel(tn),
          icon: tn === "主席" ? ICONS.flag : teamIconFor(tn)
        }));
      } else if (kind === "member-rank" || kind === "new-student-rank" || kind === "toplace-rank") {
        if (kind === "member-rank") {
          const m = state.draft.members.find((x) => x.id === memberId);
          currentValue = m ? getMemberPositionKey(m) : "member";
        } else if (kind === "new-student-rank") {
          currentValue = (state.draft.newStudent && state.draft.newStudent.rank) || "member";
        } else {
          const s = (state.draft.toPlaceStudents || []).find((x) => x.id === memberId);
          currentValue = (s && s.pendingRank) || "member";
        }
        options = [
          { value: "member", label: t("memberRoleMember") },
          { value: "teamlead", label: t("teamLead") },
          { value: "deputy", label: t("deputyLead") }
        ];
        if (kind !== "new-student-rank") {
          options.push({ value: "chair", label: t("memberRoleChair") });
        }
      } else if (kind === "new-teacher-position") {
        currentValue = (state.draft.newTeacher && state.draft.newTeacher.position) || "teacher";
        options = [
          { value: "teacher", label: t("posTeacher") },
          { value: "vp", label: t("posVP") },
          { value: "principal", label: t("posPrincipal") }
        ];
      }
      state.memberPickerTarget = { kind, memberId };
      pop.innerHTML = options.map((opt) => {
        const isCurrent = opt.value === currentValue;
        return `
          <button type="button" class="menu-item ${isCurrent ? "active" : ""}" data-action="pick-member-option" data-value="${esc(opt.value)}">
            <span class="menu-item-lead">
              ${opt.icon || ""}
              <span>${esc(opt.label)}</span>
            </span>
            ${isCurrent ? ICONS.check : ""}
          </button>
        `;
      }).join("");
      const rect = target.getBoundingClientRect();
      const minW = Math.max(176, Math.round(rect.width));
      pop.style.inset = "auto";
      pop.style.minInlineSize = `${minW}px`;
      pop.style.margin = "0";
      try { pop.showPopover(); } catch {}
      const actualW = Math.max(minW, pop.offsetWidth || minW);
      const actualH = pop.offsetHeight || Math.min(320, options.length * 42 + 16);
      const left = Math.max(12, Math.min(rect.right - actualW, window.innerWidth - actualW - 12));
      const top = (rect.bottom + actualH + 16 > window.innerHeight)
        ? Math.max(12, rect.top - actualH - 6)
        : (rect.bottom + 6);
      pop.style.top = `${Math.round(top)}px`;
      pop.style.left = `${Math.round(left)}px`;
      return;
    }

    if (action === "pick-member-option" && state.editMode === "members" && state.draft && state.memberPickerTarget) {
      const { kind, memberId } = state.memberPickerTarget;
      const val = target.dataset.value || "";
      closeOpenPopovers();
      state.memberPickerTarget = null;
      if (kind === "new-teacher-position") {
        if (!state.draft.newTeacher) state.draft.newTeacher = { code: "", name: "", position: "teacher", kind: "ca" };
        state.draft.newTeacher.position = val;
      } else if (kind === "new-student-team") {
        if (!state.draft.newStudent) state.draft.newStudent = { id: "", name: "", team: TEAMS[0].name, rank: "member" };
        state.draft.newStudent.team = val;
        if (val === "主席") state.draft.newStudent.rank = "chair";
        else if (state.draft.newStudent.rank === "chair") state.draft.newStudent.rank = "member";
      } else if (kind === "new-student-rank") {
        if (!state.draft.newStudent) state.draft.newStudent = { id: "", name: "", team: TEAMS[0].name, rank: "member" };
        state.draft.newStudent.rank = val;
      } else if (kind === "toplace-rank") {
        const stu = (state.draft.toPlaceStudents || []).find((x) => x.id === memberId);
        if (stu) stu.pendingRank = val;
      } else if (kind === "toplace-team" && val) {
        const list = state.draft.toPlaceStudents || [];
        const idx = list.findIndex((x) => x.id === memberId);
        if (idx >= 0) {
          const [stu] = list.splice(idx, 1);
          const rankKey = val === "主席" ? "chair" : (stu.pendingRank || "member");
          const roleMap = {
            chair: { role: "主席", adminRole: "Event Lead" },
            teamlead: { role: "正隊長", adminRole: "Co-Lead" },
            deputy: { role: "副隊長", adminRole: "Co-Lead" },
            member: { role: "組員", adminRole: "Member" }
          };
          const rm = roleMap[rankKey] || roleMap.member;
          delete stu.pendingRank;
          stu.team = val;
          stu.role = rm.role;
          stu.adminRole = rm.adminRole;
          state.draft.members.unshift(stu);
        }
      } else if (kind === "member-team") {
        const m = state.draft.members.find((x) => x.id === memberId);
        if (m) {
          const wasChair = m.team === "主席";
          m.team = val;
          if (m.team === "主席") {
            m.role = "主席";
            m.adminRole = "Event Lead";
          } else if (wasChair) {
            m.role = "組員";
            m.adminRole = "Member";
          }
        }
      } else if (kind === "member-rank") {
        const m = state.draft.members.find((x) => x.id === memberId);
        if (m) {
          if (val === "chair") {
            m.team = "主席";
            m.role = "主席";
            m.adminRole = "Event Lead";
          } else if (val === "teamlead") {
            if (m.team === "主席") m.team = TEAMS[0].name;
            m.role = "正隊長";
            m.adminRole = "Co-Lead";
          } else if (val === "deputy") {
            if (m.team === "主席") m.team = TEAMS[0].name;
            m.role = "副隊長";
            m.adminRole = "Co-Lead";
          } else {
            if (m.team === "主席") m.team = TEAMS[0].name;
            m.role = "組員";
            m.adminRole = "Member";
          }
        }
      }
      render();
      return;
    }

    if (action === "modal-save-apps" && state.modal && state.modal.type === "applications") {
      const url = String(state.modal.data.url || "").trim();
      if (!/^https?:\/\/.*(docs\.google\.com\/spreadsheets|sheet)/i.test(url)) {
        showToast(t("toastInvalidSheetUrl"), null, "warn");
        return;
      }
      state.appsSheetUrl = url;
      state.modal = null;
      render();
      showToast(t("toastAppsSaved"));
      return;
    }

    if (action === "modal-disconnect-apps" && state.modal && state.modal.type === "applications") {
      state.appsSheetUrl = "";
      state.modal = null;
      render();
      showToast(t("toastAppsDisconnected"), null, "info");
      return;
    }

    if (action === "modal-sync-apps" && state.modal && state.modal.type === "applications") {
      state.appsSyncedCount += 1;
      const sampleName = state.appsSyncedCount === 1 ? "中一入學簡介會" : `科組活動支援 ${state.appsSyncedCount}`;
      const newId = "ev-app-" + Date.now();
      const dateIso = "2026-12-18";
      const dm = formatDateRangeMeta(dateIso, "");
      const newEv = {
        id: newId,
        name: sampleName,
        category: "校內典禮",
        track: "Standard",
        isPast: false,
        dateIso,
        endDateIso: "",
        dateShort: dm.dateShort,
        dateStamp: dm.dateStamp,
        date: dm.date,
        assembly: "15:15",
        timeRange: "15:15–17:00",
        venue: "上禮堂",
        leadId: "5A12",
        lead: "陳加森 5A12",
        teacherCodes: ["LFL", "WBH"],
        hostTeacher: "LFL、WBH",
        caTeacher: "LFL",
        guest: "主禮嘉賓",
        briefApproved: false,
        briefApprovedAt: "",
        brief: {
          timeVenue: "15:15 上禮堂集合",
          scale: `${sampleName}（由老師申請表同步）`,
          operations: "按申請表指示安排接待及司儀支援。",
          contact: "5A12 陳加森、LFL、WBH"
        },
        noticeFields: { time: "15:15", venue: "上禮堂", contact: "5A12 陳加森" },
        enabledModules: { script: true, awardees: false, guests: true },
        materials: [],
        dutyTeams: [],
        guests: [{ name: "主禮嘉賓", title: "嘉賓", role: "嘉賓", arrived: false }]
      };
      state.events.unshift(newEv);
      state.selectedEventId = newId;
      state.modal = null;
      state.screen = "event";
      render({ resetScroll: true });
      showToast(t("toastSyncedApps", { name: sampleName }));
      return;
    }

    // Generic Confirm Dialog OK
    if (action === "modal-confirm-ok" && state.modal && state.modal.type === "confirm") {
      const fn = state.modal.onConfirm;
      state.modal = null;
      if (typeof fn === "function") fn();
      renderModal();
      return;
    }

    // v2.6 #6 & #7 All Export & Download Actions
    if (action === "download-event-zip") {
      closeOpenPopovers();
      const ev = state.events.find((e) => e.id === target.dataset.event) || getCurrentEvent();
      if (ev && EXPORTS) {
        const res = EXPORTS.exportEventZip(ev, getExportCtx());
        showToast(t("toastSavedZip", { file: res.filename }));
      }
      return;
    }

    if (action === "export-script-cue-cards") {
      closeOpenPopovers();
      const ev = getCurrentEvent();
      if (ev && EXPORTS) {
        EXPORTS.exportScriptCueCards(ev, getExportCtx());
        showToast(t("toastPrintOpened", { label: t("exportCueCards") }), null, "info");
      }
      return;
    }

    if (action === "export-script-a4-pdf") {
      closeOpenPopovers();
      const ev = getCurrentEvent();
      if (ev && EXPORTS) {
        EXPORTS.exportScriptA4Pdf(ev, getExportCtx());
        showToast(t("toastPrintOpened", { label: t("exportFullPdf") }), null, "info");
      }
      return;
    }

    if (action === "export-script-docx") {
      closeOpenPopovers();
      const ev = getCurrentEvent();
      if (ev && EXPORTS) {
        const res = EXPORTS.exportScriptDocx(ev, getExportCtx());
        showToast(t("toastExportedFile", { file: res.filename }));
      }
      return;
    }

    if (action === "export-awardees-docx") {
      closeOpenPopovers();
      const ev = getCurrentEvent();
      if (ev && EXPORTS) {
        const res = EXPORTS.exportAwardeesDocx(ev, getExportCtx());
        showToast(t("toastExportedFile", { file: res.filename }));
      }
      return;
    }

    if (action === "export-guests-docx") {
      closeOpenPopovers();
      const ev = getCurrentEvent();
      if (ev && EXPORTS) {
        const res = EXPORTS.exportGuestsDocx(ev, getExportCtx());
        showToast(t("toastExportedFile", { file: res.filename }));
      }
      return;
    }

    if (action === "export-attendance") {
      closeOpenPopovers();
      if (EXPORTS) {
        const res = EXPORTS.exportAttendanceCsv(getExportCtx(), "");
        showToast(t("toastExportedFile", { file: res.filename }));
      }
      return;
    }

    if (action === "export-team-attendance") {
      closeOpenPopovers();
      if (EXPORTS) {
        const res = EXPORTS.exportAttendanceCsv(getExportCtx(), getCoLeadTeamName());
        showToast(t("toastExportedFile", { file: res.filename }));
      }
      return;
    }

    if (action === "export-all-zip") {
      closeOpenPopovers();
      if (EXPORTS) {
        const res = EXPORTS.exportAllTakeoutZip(getExportCtx());
        showToast(t("toastSavedZip", { file: res.filename }));
      }
      return;
    }

    // v2.6 #7 Recently Deleted Toggle & Restore + Activity Log Version Restore
    if (action === "toggle-recently-deleted") {
      state.showDeleted = !state.showDeleted;
      render();
      return;
    }

    if (action === "confirm-restore-deleted") {
      const delId = target.dataset.deletedId;
      const item = state.deletedEvents.find((d) => d.event.id === delId);
      if (!item) return;
      openConfirmDialog({
        title: t("restoreEventTitle"),
        msg: t("restoreEventMsg"),
        confirmLabel: t("restore"),
        cancelLabel: t("cancel"),
        onConfirm: () => {
          const i = state.deletedEvents.findIndex((d) => d.event.id === delId);
          if (i >= 0) {
            const [restoredItem] = state.deletedEvents.splice(i, 1);
            state.events.unshift(restoredItem.event);
            state.selectedEventId = restoredItem.event.id;
            state.screen = "event";
            render({ resetScroll: true });
            showToast(t("toastRestoredEvent", { name: cleanEventTitle(restoredItem.event) }));
          }
        }
      });
      return;
    }

    if (action === "confirm-restore-version") {
      const evId = target.dataset.eventId;
      const snapId = target.dataset.snapId;
      openConfirmDialog({
        title: t("restoreVersionTitle"),
        msg: t("restoreVersionMsg"),
        confirmLabel: t("restore"),
        cancelLabel: t("cancel"),
        onConfirm: () => {
          if (restoreEventSnapshot(evId, snapId)) {
            render();
            showToast(t("toastRestoredVersion"));
          }
        }
      });
      return;
    }

    // #A13 Deliberate Password Reset (Apple HIG Alert -> Focused Copyable Result Card; Zero Change Password)
    if (action === "confirm-cred-reset") {
      const code = target.dataset.targetCode;
      const name = target.dataset.targetName || code;
      const b = getBackend();
      if (!b || !code) return;
      openConfirmDialog({
        title: t("resetPwTitle", { name }),
        msg: t("resetPwMsg"),
        confirmLabel: t("resetPassword"),
        cancelLabel: t("cancel"),
        danger: true,
        onConfirm: () => {
          const res = b.resetPassword(getCurrentActorId(), code, "Admin password reset");
          if (!res || !res.ok) {
            showToast(res?.error?.message || "Not authorised", null, "warn");
            return;
          }
          const tempPwd = res.credential?.demoPassword || "CA-RESET";
          state.revealedCreds[code] = { password: tempPwd, expiresAt: Date.now() + 30000 };
          state.modal = {
            type: "cred-reset-result",
            targetCode: code,
            targetName: name,
            password: tempPwd
          };
          renderModal();
        }
      });
      return;
    }

    if (action === "copy-reset-cred") {
      const code = target.dataset.targetCode || "";
      const pwd = target.dataset.password || "";
      const isTch = Boolean(getTeacher(code));
      const msg = formatCredShareMessage(code, pwd, isTch);
      copyText(msg, code);
      showToast(t("toastCredCopied", { code }));
      return;
    }

    // #7 & #11 Person Info Password Eye Toggle + Formatted Multi-Line Copy
    if (action === "cred-toggle-eye") {
      const code = target.dataset.targetCode;
      const b = getBackend();
      if (!b || !code) return;
      const rev = state.revealedCreds[code];
      if (rev && rev.expiresAt > Date.now()) {
        delete state.revealedCreds[code];
        renderModal();
        return;
      }
      const perms = b.getCredentialPermissions(getCurrentActorId(), code);
      const reason = perms && perms.copyRequiresReason ? "Teacher credential view" : "";
      const res = b.copyCredential(getCurrentActorId(), code, reason);
      if (!res || !res.ok) {
        showToast(res?.error?.message || "Not authorised", null, "warn");
        return;
      }
      state.revealedCreds[code] = {
        password: res.credential.demoPassword,
        expiresAt: Date.now() + 20000
      };
      renderModal();
      return;
    }

    if (action === "cred-copy") {
      const code = target.dataset.targetCode;
      const b = getBackend();
      if (!b || !code) return;
      const perms = b.getCredentialPermissions(getCurrentActorId(), code);
      const reason = perms && perms.copyRequiresReason ? "Teacher credential handover" : "";
      const res = b.copyCredential(getCurrentActorId(), code, reason);
      if (!res || !res.ok) {
        showToast(res?.error?.message || "Not authorised", null, "warn");
        return;
      }
      const isTch = Boolean(getTeacher(code));
      const credText = formatCredShareMessage(res.credential.accountCode, res.credential.demoPassword, isTch);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(credText).catch(() => {});
        }
      } catch {}
      state.revealedCreds[code] = {
        password: res.credential.demoPassword,
        expiresAt: Date.now() + 15000
      };
      clearTimeout(state.copiedTimer);
      state.copiedKey = `cred:${code}`;
      renderModal();
      showToast(t("toastCredCopied", { code }));
      state.copiedTimer = setTimeout(() => {
        state.copiedKey = "";
        if (state.modal && state.modal.type === "person") renderModal();
      }, 2000);
      setTimeout(() => {
        const rev = state.revealedCreds[code];
        if (rev && rev.expiresAt <= Date.now()) {
          delete state.revealedCreds[code];
          if (state.modal && state.modal.type === "person") renderModal();
        }
      }, 15200);
      return;
    }

    // H1 Mandatory Roll-Call Gate Actions (Mark, Confirm, Delegate — Zero Snooze)
    if (action === "gate-mark") {
      const eventId = target.dataset.eventId;
      const sessionId = target.dataset.sessionId || "main";
      const memberId = target.dataset.memberId;
      const status = target.dataset.status || "ATTENDED";
      const res = dispatchBackend({
        type: "MARK_ATTENDANCE",
        actorId: getCurrentActorId(),
        eventId,
        sessionId,
        targetMemberId: memberId,
        status
      });
      if (res && res.ok) {
        const ev = state.events.find((e) => e.id === eventId);
        if (ev && ev.dutyTeams) {
          ev.dutyTeams.forEach((t) => {
            const entry = t.members.find((m) => m.id === memberId);
            if (entry) entry.status = mapEngineStatusToUi(status);
          });
        }
        render();
        checkProactiveGates(true);
      } else {
        showToast(res?.error?.message || "Could not mark attendance", null, "warn");
      }
      return;
    }

    if (action === "gate-switch-tab" && state.modal && state.modal.type === "rollcall-gate") {
      const gateKey = target.dataset.gateKey || "";
      const b = getBackend();
      const liveGates = b ? (b.getProactiveGates(getCurrentActorId())?.blockingGates || []) : [];
      const found = liveGates.find((g) => g.gateKey === gateKey);
      if (found) {
        state.modal.gate = found;
        state.modal.gateSig = `${getCurrentActorId()}::${found.gateKey}::${found.phase || "ARRIVAL"}`;
        state.modal.view = "list";
        renderModal();
      }
      return;
    }

    if (action === "gate-confirm") {
      const eventId = target.dataset.eventId;
      const sessionId = target.dataset.sessionId || "main";
      const scopeKey = target.dataset.scopeKey || "ALL";
      const phase = target.dataset.phase || "ARRIVAL";
      const res = dispatchBackend({
        type: "CONFIRM_ROLL_CALL",
        actorId: getCurrentActorId(),
        eventId,
        sessionId,
        scopeKey,
        phase
      });
      if (res && res.ok) {
        const b = getBackend();
        const remaining = b ? (b.getProactiveGates(getCurrentActorId())?.blockingGates || []).length : 0;
        const evObj = state.events.find((x) => x.id === eventId);
        const scopeLabel = formatRollCallScopeName(scopeKey, evObj);
        state.modal = null;
        render();
        checkProactiveGates(true, { justAdvanced: true });
        showToast(remaining > 0 ? t("rollCallDoneMoreLeft", { scope: scopeLabel, n: remaining }) : t("rollCallAllDone"));
      } else {
        showToast(res?.error?.message || "Mark everyone before confirming", null, "warn");
      }
      return;
    }

    if (action === "open-gate-delegate-view" && state.modal && state.modal.type === "rollcall-gate") {
      state.modal.view = "delegate";
      renderModal();
      return;
    }

    if (action === "gate-delegate-back" && state.modal && state.modal.type === "rollcall-gate") {
      state.modal.view = "list";
      renderModal();
      return;
    }

    if (action === "gate-pick-delegate") {
      const eventId = target.dataset.eventId;
      const sessionId = target.dataset.sessionId || "main";
      const scopeKey = target.dataset.scopeKey || "ALL";
      const phase = target.dataset.phase || "ARRIVAL";
      const delegateToId = target.dataset.delegateId;
      const res = dispatchBackend({
        type: "DELEGATE_ROLL_CALL",
        actorId: getCurrentActorId(),
        eventId,
        sessionId,
        scopeKey,
        phase,
        delegateToId
      });
      if (res && res.ok) {
        state.modal = null;
        render();
        checkProactiveGates(true, { justAdvanced: true });
        const delTch = getTeacher(delegateToId);
        const delMem = getMember(delegateToId);
        const delName = delTch ? displayTeacherName(delTch) : (delMem ? delMem.name : delegateToId);
        showToast(t("toastRollCallDelegated", { name: delName }));
      } else {
        showToast(res?.error?.message || "Could not delegate", null, "warn");
      }
      return;
    }

    // H3 Edit Duty Roster 1-Tap Auto-Fill from Fair Rotation Engine
    if (action === "draft-autofill-team" && state.draft) {
      const tIdx = Number(target.dataset.teamIdx);
      const team = state.draft.dutyTeams[tIdx];
      const b = getBackend();
      const ev = getCurrentEvent();
      if (team && b) {
        const func = team.teamId.startsWith("mc") ? "mc" : (team.teamId.startsWith("bs") ? "bs" : "rc");
        const rec = b.getAutoRotationSuggestion(ev ? ev.id : null, [func])?.[func];
        const suggestedIds = new Set([
          ...((rec?.recommendedCoLeads || []).map((x) => x.memberId)),
          ...((rec?.recommendedMembers || []).map((x) => x.memberId))
        ]);
        const sameTeamIds = new Set(team.members.map((m) => m.id));
        const pickIds = Array.from(suggestedIds).filter((id) => sameTeamIds.has(id));
        if (pickIds.length) {
          team.members.forEach((entry) => {
            const on = pickIds.includes(entry.id);
            entry.onDuty = on;
            entry.status = on ? "attended" : "excluded";
            if (on && (!entry.role || entry.role.includes("輪休"))) {
              entry.role = func === "mc" ? "輪值司儀" : "當值支援";
            }
          });
        } else {
          // Sort by role + lowest attendance and pick top 4
          const sorted = team.members.slice().sort((a, b2) => compareMembersByRole(getMember(a.id), getMember(b2.id), ev ? ev.id : ""));
          const topIds = new Set(sorted.slice(0, 4).map((x) => x.id));
          team.members.forEach((entry) => {
            const on = topIds.has(entry.id);
            entry.onDuty = on;
            entry.status = on ? "attended" : "excluded";
          });
        }
        render();
        showToast(`Auto-filled ${displayTeamName(team.teamName, team.teamId)}`);
      }
      return;
    }

    // H4 Handover & 5-Line Deputy Quick Card
    if (action === "open-handover-sheet") {
      closeOpenPopovers();
      const evId = target.dataset.event || (getCurrentEvent() ? getCurrentEvent().id : "");
      state.sheetStack = [];
      state.modal = { type: "handover", eventId: evId, data: { delegateId: "5B02", reason: "" } };
      renderModal();
      return;
    }

    if (action === "modal-pick-delegate" && state.modal && state.modal.type === "handover") {
      state.modal.data.delegateId = target.dataset.memberId;
      renderModal();
      return;
    }

    if (action === "modal-initiate-handover" && state.modal && state.modal.type === "handover") {
      const evId = state.modal.eventId;
      const delegateId = state.modal.data.delegateId;
      const reason = String(state.modal.data.reason || "Temporary Event Lead handover").trim();
      const res = dispatchBackend({
        type: "INITIATE_HANDOVER",
        actorId: getCurrentActorId(),
        eventId: evId,
        delegateId,
        reason
      });
      if (res && res.ok) {
        const card = res.events?.[0]?.payload?.deputyQuickCard || {
          whoReportsToYou: ["3C01", "5B02"],
          whenToCallTeacher: "凡涉學生安全、校規衝突或嘉賓行程突變，即時聯絡當值 CA 老師",
          currentUnmarkedCount: 0,
          emergencyContacts: ["LFL"]
        };
        state.modal = { type: "deputy-card", eventId: evId, delegateId, card };
        render();
        showToast("Handover initiated");
      } else {
        showToast(res?.error?.message || "Could not initiate handover", null, "warn");
      }
      return;
    }

    if (action === "modal-accept-handover" && state.modal && state.modal.type === "deputy-card") {
      const { eventId, delegateId } = state.modal;
      const res = dispatchBackend({
        type: "ACCEPT_HANDOVER",
        actorId: delegateId,
        eventId
      });
      state.modal = null;
      render();
      if (res && res.ok) {
        const del = getMember(delegateId);
        showToast(`${del ? del.name : delegateId} is now active Event Lead`);
      } else {
        showToast("Handover recorded");
      }
      return;
    }

    if (action === "modal-decline-handover" && state.modal && state.modal.type === "deputy-card") {
      const { eventId, delegateId } = state.modal;
      dispatchBackend({ type: "REJECT_HANDOVER", actorId: delegateId, eventId, reason: "Declined" });
      state.modal = null;
      render();
      showToast("Handover declined", null, "info");
      return;
    }

    if (action === "return-handover") {
      closeOpenPopovers();
      const evId = target.dataset.event || (getCurrentEvent() ? getCurrentEvent().id : "");
      const res = dispatchBackend({
        type: "RETURN_HANDOVER",
        actorId: getCurrentActorId(),
        eventId: evId
      });
      render();
      showToast(res && res.ok ? "Returned Event Lead control" : "Handover returned");
      return;
    }

    // H6 Read-Only Activity Log Drawer
    if (action === "open-activity-log") {
      closeOpenPopovers();
      const evId = target.dataset.event || (getCurrentEvent() ? getCurrentEvent().id : "");
      state.sheetStack = [];
      state.modal = { type: "activity-log", eventId: evId };
      renderModal();
      return;
    }

    if (action === "go-screen") {
      closeOpenPopovers();
      dismissInfoToast();
      const next = target.dataset.screen;
      const curEv = getCurrentEvent();
      if (next === "members" && !canViewMembers()) return;
      if (next === "notices" && !canSeeNotices()) return;
      if (next === "card" && !canSeeDutyCard() && !(curEv && (curEv.dayShifts || curEv.poolShifts))) return;
      state.screen = next;
      state.editMode = null;
      state.draft = null;
      render({ resetScroll: true });
      return;
    }

    if (action === "open-event") {
      closeOpenPopovers();
      dismissInfoToast();
      state.selectedEventId = target.dataset.event;
      syncClockForEvent(state.selectedEventId);
      state.screen = "event";
      state.editMode = null;
      state.draft = null;
      render({ resetScroll: true });
      checkProactiveGates(true);
      return;
    }

    if (action === "open-member-card") {
      closeOpenPopovers();
      dismissInfoToast();
      state.selectedEventId = target.dataset.event;
      syncClockForEvent(state.selectedEventId);
      state.cardReturnScreen = isDesktop() ? "event" : "home";
      state.screen = "card";
      state.editMode = null;
      render({ resetScroll: true });
      return;
    }

    // #B8 Liquid Glass People Filter Popover & #B11 Dynamic KPI Breakdown Sheet
    if (action === "set-people-filter") {
      closeOpenPopovers();
      state.teamFilter = target.dataset.filter || "AllPeople";
      render();
      return;
    }

    if (action === "open-kpi-breakdown") {
      closeOpenPopovers();
      state.sheetStack = [];
      state.modal = { type: "kpi-breakdown", kpi: target.dataset.kpi || "recognitions" };
      renderModal();
      return;
    }

    if (action === "open-event-debrief") {
      closeOpenPopovers();
      dismissInfoToast();
      if (target.dataset.event) state.selectedEventId = target.dataset.event;
      syncClockForEvent(state.selectedEventId);
      state.debriefTab = "my";
      state.debriefStep = 1;
      state.debriefReturnScreen = isDesktop() ? "event" : "home";
      state.screen = "review";
      state.editMode = null;
      render({ resetScroll: true });
      return;
    }

    if (action === "open-debrief") {
      dismissInfoToast();
      state.debriefTab = "my";
      state.debriefStep = 1;
      state.debriefReturnScreen = "event";
      state.screen = "review";
      state.editMode = null;
      render({ resetScroll: true });
      return;
    }

    if (action === "go-signout") {
      state.debriefTab = "my";
      state.debriefStep = 1;
      state.debriefReturnScreen = "card";
      state.screen = "review";
      state.editMode = null;
      render({ resetScroll: true });
      return;
    }

    if (action === "set-debrief-tab") {
      state.debriefTab = target.dataset.tab;
      render({ resetScroll: true });
      return;
    }

    if (action === "debrief-next-step") {
      state.debriefStep = 2;
      render({ resetScroll: true });
      return;
    }

    if (action === "debrief-prev-step") {
      state.debriefStep = 1;
      render({ resetScroll: true });
      return;
    }

    // #A11 Inline Pre-Event Past Lesson Actions on Brief (Apply to Brief / Dismiss — preserves composed original operations!)
    if (action === "apply-past-lesson") {
      const ev = getCurrentEvent();
      const issueId = target.dataset.issueId;
      const issue = state.issues.find((x) => x.id === issueId);
      if (ev && issue) {
        const key = `${ev.id}:${issue.id}`;
        if (!ev.brief) ev.brief = {};
        const hadOwnOps = Object.prototype.hasOwnProperty.call(ev.brief, "operations");
        const prevRawOps = ev.brief.operations;
        const prevComposed = composeBriefOperations(ev.brief);
        const addition = issue.fix || issue.keep || "";
        ev.brief.operations = prevComposed ? `${prevComposed}\n\n• ${addition}` : `• ${addition}`;
        state.appliedLessons[key] = true;
        render();
        showToast(t("toastAddedToBrief"), () => {
          if (hadOwnOps) ev.brief.operations = prevRawOps;
          else delete ev.brief.operations;
          delete state.appliedLessons[key];
          render();
        });
      }
      return;
    }

    if (action === "dismiss-past-lesson") {
      const ev = getCurrentEvent();
      const issueId = target.dataset.issueId;
      if (ev && issueId) {
        state.dismissedLessons[`${ev.id}:${issueId}`] = true;
        render();
      }
      return;
    }

    // 1-Tap Instant Copy Plain Roster (#8 — Zero Modal!)
    if (action === "instant-copy-roster") {
      const scope = target.dataset.scope || (getCurrentEvent() ? getCurrentEvent().id : "All");
      const copyKey = target.dataset.copyKey || "roster";
      triggerInstantRosterCopy(scope, copyKey);
      return;
    }

    // Universal Person & Group Info Sheets (strictly read-only inspection; zone assignment lives in the zone picker)
    if (action === "inspect-person") {
      closeOpenPopovers();
      const nextModal = {
        type: "person",
        kind: target.dataset.personKind || "student",
        id: target.dataset.personId,
        pendingId: target.dataset.pendingId || "",
        eventId: target.dataset.eventContext || ""
      };
      if (state.modal && (state.modal.type === "person" || state.modal.type === "group")) {
        const same = state.modal.type === "person" && state.modal.kind === nextModal.kind && state.modal.id === nextModal.id;
        if (!same) state.sheetStack.push(state.modal);
      } else {
        state.sheetStack = [];
      }
      state.modal = nextModal;
      renderModal();
      return;
    }

    if (action === "inspect-group") {
      closeOpenPopovers();
      const nextModal = {
        type: "group",
        teamName: target.dataset.team || ""
      };
      if (state.modal && (state.modal.type === "person" || state.modal.type === "group")) {
        const same = state.modal.type === "group" && state.modal.teamName === nextModal.teamName;
        if (!same) state.sheetStack.push(state.modal);
      } else {
        state.sheetStack = [];
      }
      state.modal = nextModal;
      renderModal();
      return;
    }

    if (action === "sheet-back") {
      if (state.sheetStack.length) {
        state.modal = state.sheetStack.pop();
        renderModal();
      } else {
        state.modal = null;
        renderModal();
      }
      return;
    }

    if (action === "jump-event-from-dialog") {
      state.modal = null;
      state.sheetStack = [];
      state.selectedEventId = target.dataset.event;
      state.screen = "event";
      state.editMode = null;
      state.draft = null;
      render({ resetScroll: true });
      return;
    }

    // ===== NEW / EDIT EVENT =====

    if (action === "open-new-event") {
      closeOpenPopovers();
      state.returnScreen = state.screen;
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      state.eventEditor = {
        isNew: true,
        eventId: "",
        name: "",
        track: "Standard",
        category: "早會頒獎",
        dateIso: "2026-12-15",
        endDateIso: "",
        showEndDate: false,
        assembly: "07:45",
        venue: "",
        leadId: "5A12",
        leadIds: ["5A12"],
        teacherCodes: ["LFL"],
        selectedTeamIds: (() => {
          const rec = Array.from(getRecommendedTeamIds(null));
          return rec.length ? rec : ["mc-a", "bs-a"];
        })(),
        shifts: [
          { id: "shift-1", jobType: "reception", title: "", target: 6 }
        ],
        enabledModules: { script: true, awardees: true, guests: true },
        materials: []
      };
      state.editorInitialJson = JSON.stringify(state.eventEditor);
      state.screen = "event-editor";
      render({ resetScroll: true });
      return;
    }

    if (action === "open-edit-event") {
      closeOpenPopovers();
      const ev = getCurrentEvent();
      if (!ev) return;
      state.returnScreen = "event";
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      const chairIds = new Set(state.members.filter((m) => m.team === "主席").map((m) => m.id));
      const existingShifts = [];
      if (ev.poolShifts && ev.poolShifts.length) {
        ev.poolShifts.forEach((s) => {
          existingShifts.push({
            id: s.id,
            jobType: s.jobType || inferShiftJobType(s.title),
            title: s.title,
            target: Number(s.target) || 6
          });
        });
      } else if (ev.dayShifts && ev.dayShifts.length) {
        const seen = new Set();
        ev.dayShifts.forEach((d) => {
          (d.zones || []).forEach((z) => {
            if (seen.has(z.title)) return;
            seen.add(z.title);
            existingShifts.push({
              id: z.id,
              jobType: z.jobType || inferShiftJobType(z.title),
              title: z.title,
              target: Number(z.target) || 6
            });
          });
        });
      }
      if (!existingShifts.length) {
        existingShifts.push({ id: "shift-1", jobType: "reception", title: "校門接待及分流", target: 6 });
      }
      const inferredEnd = inferEndDateIso(ev);
      const validLeadIds = getEventLeadIds(ev).filter((id) => chairIds.has(id));
      const initialLeadIds = validLeadIds.length ? validLeadIds : [Array.from(chairIds)[0] || "5A12"];
      state.eventEditor = {
        isNew: false,
        eventId: ev.id,
        name: cleanEventTitle(ev),
        track: ev.track,
        category: ev.category || "早會頒獎",
        dateIso: ev.dateIso || "2026-12-15",
        endDateIso: inferredEnd,
        showEndDate: Boolean(inferredEnd),
        assembly: ev.assembly || "07:45",
        venue: ev.venue || "",
        leadId: initialLeadIds[0],
        leadIds: initialLeadIds,
        teacherCodes: [...eventTeachersList(ev)],
        selectedTeamIds: Array.from(new Set((ev.dutyTeams || []).map((tm) => (tm.teamId === "mc-core" ? "mc-a" : tm.teamId)))),
        shifts: existingShifts,
        enabledModules: { ...getEventEnabledModules(ev) },
        materials: (ev.materials || []).map((m) => ({
          id: m.id,
          kind: m.kind || "link",
          title: m.title || "",
          fileName: m.fileName || "",
          fileSize: m.fileSize || 0,
          url: m.url || ""
        }))
      };
      state.editorInitialJson = JSON.stringify(state.eventEditor);
      state.screen = "event-editor";
      render({ resetScroll: true });
      return;
    }

    if (action === "open-date-cell") {
      if (e.target.closest("[data-action='ed-clear-end-date'], [data-action='ed-show-end-date']")) return;
      const inp = target.querySelector('input[type="date"]');
      if (inp) {
        try { if (typeof inp.showPicker === "function") inp.showPicker(); else inp.focus(); } catch { inp.focus(); }
      }
      return;
    }

    if (action === "ed-show-end-date" && state.eventEditor) {
      state.eventEditor.showEndDate = true;
      render();
      return;
    }

    if (action === "ed-clear-end-date" && state.eventEditor) {
      e.stopPropagation();
      state.eventEditor.endDateIso = "";
      state.eventEditor.showEndDate = false;
      render();
      return;
    }

    if (action === "ed-set-track" && state.eventEditor) {
      const nextTrack = target.dataset.track;
      state.eventEditor.track = nextTrack;
      if (state.eventEditor.isNew) {
        const isStd = nextTrack === "Standard";
        state.eventEditor.enabledModules = { script: isStd, awardees: isStd, guests: isStd };
      }
      render();
      return;
    }

    if (action === "ed-toggle-module" && state.eventEditor) {
      const mod = target.dataset.mod;
      if (!state.eventEditor.enabledModules) {
        const isStd = state.eventEditor.track === "Standard";
        state.eventEditor.enabledModules = { script: isStd, awardees: isStd, guests: isStd };
      }
      const next = !state.eventEditor.enabledModules[mod];
      state.eventEditor.enabledModules[mod] = next;
      target.classList.toggle("active", next);
      target.setAttribute("aria-pressed", String(next));
      return;
    }

    if (action === "ed-pick-mat-file" && state.eventEditor) {
      document.getElementById("ed-mat-file-input")?.click();
      return;
    }

    if (action === "ed-add-material" && state.eventEditor) {
      if (!Array.isArray(state.eventEditor.materials)) state.eventEditor.materials = [];
      state.eventEditor.materials.push({
        id: "mat-" + Date.now() + "-" + state.eventEditor.materials.length,
        kind: "link",
        title: "",
        url: ""
      });
      render();
      return;
    }

    if (action === "ed-remove-material" && state.eventEditor) {
      const idx = Number(target.dataset.matIdx);
      if (Array.isArray(state.eventEditor.materials) && idx >= 0) {
        state.eventEditor.materials.splice(idx, 1);
        render();
      }
      return;
    }

    if ((action === "ed-toggle-lead" || action === "ed-set-lead") && state.eventEditor) {
      const lid = target.dataset.leadId;
      if (!Array.isArray(state.eventEditor.leadIds) || !state.eventEditor.leadIds.length) {
        state.eventEditor.leadIds = state.eventEditor.leadId ? [state.eventEditor.leadId] : [];
      }
      const idx = state.eventEditor.leadIds.indexOf(lid);
      if (idx >= 0) {
        if (state.eventEditor.leadIds.length <= 1) {
          showToast(t("toastMinOneLead"), null, "info");
          return;
        }
        state.eventEditor.leadIds.splice(idx, 1);
      } else {
        state.eventEditor.leadIds.push(lid);
      }
      state.eventEditor.leadId = state.eventEditor.leadIds[0];
      const grp = target.closest(".lead-pick-group");
      if (grp) {
        grp.querySelectorAll('[data-action="ed-toggle-lead"]').forEach((btn) => {
          const on = state.eventEditor.leadIds.includes(btn.dataset.leadId);
          btn.classList.toggle("selected", on);
          btn.setAttribute("aria-checked", String(on));
        });
      } else {
        render();
      }
      return;
    }

    if (action === "ed-apply-fair-rotation" && state.eventEditor) {
      const prev = [...(state.eventEditor.selectedTeamIds || [])];
      const rec = Array.from(getRecommendedTeamIds(state.eventEditor.eventId || null));
      state.eventEditor.selectedTeamIds = rec.length ? rec : ["mc-a", "bs-a", "rc-a"];
      render();
      showToast(t("toastFairRotationSelected"), () => {
        if (state.eventEditor) {
          state.eventEditor.selectedTeamIds = prev;
          render();
        }
      });
      return;
    }

    if (action === "ed-add-shift" && state.eventEditor) {
      if (!Array.isArray(state.eventEditor.shifts)) state.eventEditor.shifts = [];
      state.eventEditor.shifts.push({
        id: "shift-" + Date.now() + "-" + state.eventEditor.shifts.length,
        jobType: "reception",
        title: "",
        target: 4
      });
      render();
      return;
    }

    if (action === "ed-remove-shift" && state.eventEditor) {
      const idx = Number(target.dataset.shiftIdx);
      if (Array.isArray(state.eventEditor.shifts) && state.eventEditor.shifts.length > 1 && idx >= 0) {
        state.eventEditor.shifts.splice(idx, 1);
        render();
      }
      return;
    }

    if (action === "ed-remove-teacher" && state.eventEditor) {
      const code = target.dataset.code;
      const idx = state.eventEditor.teacherCodes.indexOf(code);
      if (idx >= 0) state.eventEditor.teacherCodes.splice(idx, 1);
      render();
      return;
    }

    if (action === "open-pick-teachers-sheet" && state.eventEditor) {
      state.sheetStack = [];
      state.modal = { type: "pick-teachers", data: { code: "" } };
      renderModal();
      return;
    }

    if (action === "ed-toggle-teacher-in-sheet" && state.eventEditor) {
      const code = target.dataset.code;
      const idx = state.eventEditor.teacherCodes.indexOf(code);
      if (idx >= 0) state.eventEditor.teacherCodes.splice(idx, 1);
      else state.eventEditor.teacherCodes.push(code);
      render();
      return;
    }

    if (action === "ed-toggle-team-chip" && state.eventEditor) {
      const tid = target.dataset.teamId;
      const idx = state.eventEditor.selectedTeamIds.indexOf(tid);
      if (idx >= 0) state.eventEditor.selectedTeamIds.splice(idx, 1);
      else state.eventEditor.selectedTeamIds.push(tid);
      render();
      return;
    }

    if (action === "modal-add-teacher-code" && state.modal && state.eventEditor) {
      const raw = String(state.modal.data.code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!raw) {
        showToast(t("toastEnterTeacherCode"), null, "warn");
        return;
      }
      let createdNew = false;
      if (!getTeacher(raw)) {
        createdNew = true;
        state.teachers.push({
          code: raw,
          name: `${raw} 老師`,
          englishName: raw,
          role: "Host Teacher",
          department: "Teaching Staff",
          avatar: raw[0]
        });
      }
      if (!state.eventEditor.teacherCodes.includes(raw)) {
        state.eventEditor.teacherCodes.push(raw);
      }
      state.modal.data.code = "";
      render();
      if (createdNew) {
        const tempPwd = `CA-${raw}-26`;
        const msg = formatCredShareMessage(raw, tempPwd, true);
        showToast(t("toastCreatedTeacher", { code: raw }), () => {
          copyText(msg, raw);
        }, "ok", t("copy"));
      } else {
        showToast(t("toastAddedCode", { code: raw }));
      }
      return;
    }

    if (action === "cancel-event-editor") {
      const leaveEditor = () => {
        state.eventEditor = null;
        state.editorInitialJson = "";
        state.screen = state.returnScreen || (isDesktop() ? "event" : "home");
        render({ resetScroll: true });
      };
      if (isEditorDirty()) {
        openConfirmDialog({
          title: t("discardTitle"),
          msg: t("discardMsg"),
          confirmLabel: t("discard"),
          cancelLabel: t("keepEditing"),
          danger: true,
          onConfirm: leaveEditor
        });
      } else {
        leaveEditor();
      }
      return;
    }

    if (action === "save-event-editor" && state.eventEditor) {
      const ed = state.eventEditor;
      const title = ed.name.trim();
      if (!title) {
        showToast("Please enter an event title");
        return;
      }
      const dateMeta = formatDateRangeMeta(ed.dateIso, ed.endDateIso);
      const leadIds = (Array.isArray(ed.leadIds) && ed.leadIds.length)
        ? Array.from(new Set(ed.leadIds))
        : [ed.leadId || "5A12"];
      const leadMem = getMember(leadIds[0]) || getMember("5A12") || state.members[0];
      const leadDisplay = leadIds.map((id) => {
        const lm = getMember(id) || SEED_MEMBERS_BY_ID.get(id);
        return lm ? `${lm.name} ${lm.id}` : id;
      }).join("、");
      const teachers = ed.teacherCodes.length ? [...ed.teacherCodes] : ["LFL"];

      if (ed.isNew) {
        const newId = "ev-custom-" + Date.now();
        const newEv = {
          id: newId,
          name: title,
          category: ed.category,
          track: ed.track,
          isPast: false,
          dateIso: ed.dateIso,
          endDateIso: ed.endDateIso || "",
          dateShort: dateMeta.dateShort,
          dateStamp: dateMeta.dateStamp,
          date: dateMeta.date,
          assembly: ed.assembly.trim() || "07:45",
          timeRange: ed.assembly.trim() || "07:45",
          venue: ed.venue.trim() || "下禮堂",
          leadId: leadMem.id,
          leadIds,
          lead: leadDisplay,
          teacherCodes: teachers,
          hostTeacher: teachers.join("、"),
          caTeacher: teachers[0],
          guest: "主禮嘉賓",
          briefApproved: false,
          briefApprovedAt: "",
          brief: {
            timeVenue: `${ed.assembly.trim() || "07:45"} ${ed.venue.trim() || "下禮堂"}集合`,
            scale: `${title}（待補充規模）`,
            operations: "按當值名單分工及準備器材。\n\n現場可按實際人流微調隊列，如有臨時調動由 Event Lead 協調補位。",
            contact: `${leadMem.id} ${leadMem.name}、${teachers.join("、")}`
          },
          noticeFields: {
            time: ed.assembly.trim() || "07:45",
            venue: ed.venue.trim() || "下禮堂",
            contact: `${leadMem.id} ${leadMem.name}`
          },
          enabledModules: { ...(ed.enabledModules || { script: ed.track === "Standard", awardees: ed.track === "Standard", guests: ed.track === "Standard" }) },
          materials: (ed.materials || []).filter((m) => String(m.title || "").trim() || String(m.url || "").trim() || String(m.fileName || "").trim()).map((m) => ({
            id: m.id || ("mat-" + Date.now()),
            kind: m.kind || "link",
            title: String(m.title || m.fileName || m.url || "").trim(),
            fileName: m.fileName || "",
            fileSize: m.fileSize || 0,
            url: String(m.url || "").trim()
          }))
        };

        if (newEv.enabledModules.script) {
          newEv.script = {
            opening: `各位老師、各位同學，早晨。今日將進行${title}，謹代表學校恭請主禮嘉賓上台。`,
            handoverNote: "",
            closing: `多謝各位出席及支持${title}。`
          };
        }
        if (newEv.enabledModules.guests) {
          newEv.guests = [{ name: "主禮嘉賓", title: "主禮嘉賓", role: "嘉賓", arrived: false }];
        }
        if (newEv.enabledModules.awardees) {
          newEv.awardRounds = [{
            id: "r-" + Date.now(),
            title: "第一輪獎項",
            leadIn: "以下頒發獎項，請獲獎同學上台領獎：",
            note: "",
            awardees: []
          }];
        }

        if (ed.track === "Standard") {
          newEv.dutyTeams = ed.selectedTeamIds.map((tid) => {
            const tm = TEAMS.find((x) => x.id === tid);
            const membersInTeam = state.members.filter((m) => m.team === tm.name);
            return {
              teamId: tm.id,
              teamName: tm.name,
              coLeads: tm.leads.join("、"),
              members: membersInTeam.map((m, idx) => ({
                id: m.id,
                role: idx < 4 ? (m.role === "組員" ? "當值支援" : m.role) : "本場輪休",
                onDuty: idx < 4,
                status: idx < 4 ? "attended" : "excluded"
              }))
            };
          });
        } else {
          const validShifts = (ed.shifts || []).filter((s) => String(s.title || "").trim() || ed.shifts.length === 1);
          newEv.corePosts = [{ id: leadMem.id, role: "現場總台負責", status: "attended" }];
          newEv.poolShifts = (validShifts.length ? validShifts : [{ id: "shift-" + Date.now(), jobType: "reception", title: `${title}接待更`, target: 6 }]).map((s, idx) => {
            const jt = getShiftJobTypeMeta(s.jobType);
            return {
              id: s.id || ("shift-" + Date.now() + "-" + idx),
              jobType: jt.id,
              title: String(s.title || "").trim() || `${title}${jt.label}更`,
              time: ed.assembly.trim() || "08:00–10:00",
              venue: newEv.venue,
              contactId: leadMem.id,
              contact: `${leadMem.id} ${leadMem.name}`,
              target: Math.max(1, Number(s.target) || 6),
              desc: `負責現場${jt.label}及支援。`,
              authority: ["人流增加時可主動開新隊分流", "遇特別情況即時聯絡現場負責人"],
              claimedIds: idx === 0 ? [leadMem.id] : [],
              leaveIds: []
            };
          });
        }

        state.events.unshift(newEv);
        state.selectedEventId = newId;
        state.eventEditor = null;
        state.editorInitialJson = "";
        state.screen = "event";
        render({ resetScroll: true });
        showToast(t("toastCreatedEvent", { name: title }));
        return;
      }

      const ev = state.events.find((e) => e.id === ed.eventId);
      if (ev) {
        recordEventSnapshot(ev, t("editEvent"));
        ev.name = title;
        ev.track = ed.track;
        ev.category = ed.category || (ed.track === "Standard" ? "早會頒獎" : "校外比賽接待");
        ev.dateIso = ed.dateIso;
        ev.endDateIso = ed.endDateIso || "";
        ev.dateShort = dateMeta.dateShort;
        ev.dateStamp = dateMeta.dateStamp;
        ev.date = dateMeta.date;
        ev.assembly = ed.assembly.trim() || ev.assembly;
        ev.venue = ed.venue.trim() || ev.venue;
        ev.leadId = leadMem.id;
        ev.leadIds = leadIds;
        ev.lead = leadDisplay;
        ev.teacherCodes = teachers;
        ev.enabledModules = { ...(ed.enabledModules || getEventEnabledModules(ev)) };
        ev.materials = (ed.materials || []).filter((m) => String(m.title || "").trim() || String(m.url || "").trim() || String(m.fileName || "").trim()).map((m) => ({
          id: m.id || ("mat-" + Date.now()),
          kind: m.kind || "link",
          title: String(m.title || m.fileName || m.url || "").trim(),
          fileName: m.fileName || "",
          fileSize: m.fileSize || 0,
          url: String(m.url || "").trim()
        }));

        if (ev.enabledModules.script && !ev.script) {
          ev.script = { opening: `各位老師、各位同學，早晨。歡迎來到${title}。`, handoverNote: "", closing: `多謝各位支持${title}。` };
        }
        if (ev.enabledModules.guests && !ev.guests) {
          ev.guests = [{ name: "主禮嘉賓", title: "主禮嘉賓", role: "嘉賓", arrived: false }];
        }
        if (ev.enabledModules.awardees && !ev.awardRounds) {
          ev.awardRounds = [{
            id: "r-" + Date.now(),
            title: "第一輪獎項",
            leadIn: "以下頒發獎項，請獲獎同學上台領獎：",
            note: "",
            awardees: []
          }];
        }

        if (ed.track === "Standard") {
          const existingByTid = new Map();
          (ev.dutyTeams || []).forEach((dt) => {
            const normId = dt.teamId === "mc-core" ? "mc-a" : dt.teamId;
            existingByTid.set(normId, dt);
          });
          ev.dutyTeams = ed.selectedTeamIds.map((tid) => {
            if (existingByTid.has(tid)) return existingByTid.get(tid);
            const tm = TEAMS.find((x) => x.id === tid);
            const membersInTeam = sortRosterEntries(state.members.filter((m) => m.team === tm.name));
            return {
              teamId: tm.id,
              teamName: tm.name,
              coLeads: tm.leads.join("、"),
              members: membersInTeam.map((m, idx) => ({
                id: m.id,
                role: idx < 4 ? (m.role === "組員" ? "當值支援" : displayDutyRole(m.role)) : "本場輪休",
                onDuty: idx < 4,
                status: idx < 4 ? "attended" : "excluded"
              }))
            };
          });
          if (!ev.guests) ev.guests = [{ name: "主禮嘉賓", title: "主禮嘉賓", role: "頒獎嘉賓", arrived: false }];
          if (!ev.awardRounds) {
            ev.awardRounds = [{
              id: "r-" + Date.now(),
              title: "第一輪獎項",
              leadIn: "以下頒發獎項，請獲獎同學上台領獎：",
              note: "",
              awardees: []
            }];
          }
        } else {
          ev.corePosts = ev.corePosts || [{ id: leadMem.id, role: "現場總台負責", status: "attended" }];
          if (!ev.dayShifts) {
            const existingById = new Map((ev.poolShifts || []).map((s) => [s.id, s]));
            const validShifts = (ed.shifts || []).filter((s) => String(s.title || "").trim() || ed.shifts.length === 1);
            ev.poolShifts = (validShifts.length ? validShifts : [{ id: "shift-" + Date.now(), jobType: "reception", title: `${title}接待更`, target: 6 }]).map((s, idx) => {
              const prev = existingById.get(s.id);
              const jt = getShiftJobTypeMeta(s.jobType);
              return {
                id: prev ? prev.id : (s.id || ("shift-" + Date.now() + "-" + idx)),
                jobType: jt.id,
                title: String(s.title || "").trim() || `${title}${jt.label}更`,
                time: prev ? prev.time : (ev.assembly || "08:00–10:00"),
                venue: prev ? prev.venue : ev.venue,
                contactId: prev ? prev.contactId : leadMem.id,
                contact: prev ? prev.contact : `${leadMem.id} ${leadMem.name}`,
                target: Math.max(1, Number(s.target) || 6),
                desc: prev ? prev.desc : `負責現場${jt.label}及支援。`,
                authority: prev ? prev.authority : ["人流增加時可主動開新隊分流", "遇特別情況即時聯絡現場負責人"],
                claimedIds: prev ? prev.claimedIds : (idx === 0 ? [leadMem.id] : []),
                leaveIds: prev ? prev.leaveIds : []
              };
            });
          }
        }
      }
      state.eventEditor = null;
      state.editorInitialJson = "";
      state.screen = "event";
      render({ resetScroll: true });
      showToast(t("toastSavedEvent"));
      return;
    }

    if ((action === "confirm-delete-current-event" || action === "delete-current-event") && state.eventEditor && !state.eventEditor.isNew) {
      const targetId = state.eventEditor.eventId;
      openConfirmDialog({
        title: t("deleteEventTitle"),
        msg: t("deleteEventMsg"),
        confirmLabel: t("delete"),
        cancelLabel: t("cancel"),
        danger: true,
        onConfirm: () => {
          const idx = state.events.findIndex((e) => e.id === targetId);
          if (idx >= 0) {
            const [removed] = state.events.splice(idx, 1);
            state.deletedEvents.unshift({ event: removed, deletedAt: Date.now() });
            state.selectedEventId = state.events[0] ? state.events[0].id : "";
            state.eventEditor = null;
            state.editorInitialJson = "";
            state.screen = isDesktop() ? "event" : "home";
            render({ resetScroll: true });
            showToast(t("toastDeletedEvent", { name: cleanEventTitle(removed) }), () => {
              const delIdx = state.deletedEvents.findIndex((d) => d.event.id === removed.id);
              if (delIdx >= 0) state.deletedEvents.splice(delIdx, 1);
              state.events.splice(idx, 0, removed);
              state.selectedEventId = removed.id;
              state.screen = "event";
              render({ resetScroll: true });
            });
          }
        }
      });
      return;
    }

    // ===== STRUCTURAL EDIT MODES & FOCUSED SHEETS =====

    if (action === "cancel-edit") {
      const exitEdit = () => {
        state.editMode = null;
        state.draft = null;
        state.draftInitialJson = "";
        render({ resetScroll: true });
      };
      if (isDraftDirty()) {
        openConfirmDialog({
          title: t("discardTitle"),
          msg: t("discardMsg"),
          confirmLabel: t("discard"),
          cancelLabel: t("keepEditing"),
          danger: true,
          onConfirm: exitEdit
        });
      } else {
        exitEdit();
      }
      return;
    }

    // Brief
    if (action === "start-edit-brief") {
      const ev = getCurrentEvent();
      state.editMode = "brief";
      state.draft = {
        timeVenue: (ev.brief && ev.brief.timeVenue) || "",
        scale: (ev.brief && ev.brief.scale) || "",
        guest: ev.guest || "",
        contact: (ev.brief && ev.brief.contact) || "",
        operations: composeBriefOperations(ev.brief)
      };
      state.draftInitialJson = JSON.stringify(state.draft);
      render({ resetScroll: true });
      return;
    }

    if (action === "save-brief" && state.draft) {
      const ev = getCurrentEvent();
      recordEventSnapshot(ev, t("editBrief"));
      ev.brief = {
        ...(ev.brief || {}),
        timeVenue: state.draft.timeVenue.trim(),
        scale: state.draft.scale.trim(),
        contact: state.draft.contact.trim(),
        operations: state.draft.operations.trim()
      };
      ev.guest = state.draft.guest.trim();
      ev.briefApproved = false;
      dispatchBackend({
        type: "EDIT_BRIEF",
        actorId: getCurrentActorId(),
        eventId: ev.id,
        briefPatch: {
          timeVenue: ev.brief.timeVenue,
          scale: ev.brief.scale,
          contact: ev.brief.contact,
          operations: ev.brief.operations
        }
      });
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      render({ resetScroll: true });
      showToast(t("toastSavedBrief"));
      return;
    }

    if (action === "toggle-brief-approve") {
      const ev = getCurrentEvent();
      const prev = ev.briefApproved;
      ev.briefApproved = !prev;
      if (ev.briefApproved) {
        dispatchBackend({
          type: "CONFIRM_BRIEF",
          actorId: getCurrentActorId(),
          eventId: ev.id
        });
      }
      render();
      showToast(ev.briefApproved ? "Brief confirmed" : "Approval withdrawn", () => {
        ev.briefApproved = prev;
        render();
      });
      return;
    }

    // Duty Roster (Direct Left Check-Circle + Inline Role Input)
    if (action === "start-edit-duty") {
      const ev = getCurrentEvent();
      state.editMode = "duty";
      state.draft = { dutyTeams: clone(ev.dutyTeams || []) };
      state.draftInitialJson = JSON.stringify(state.draft);
      render({ resetScroll: true });
      return;
    }

    if (action === "draft-toggle-duty-check" && state.draft) {
      const tIdx = Number(target.dataset.teamIdx);
      const mIdx = Number(target.dataset.memberIdx);
      const entry = state.draft.dutyTeams[tIdx]?.members[mIdx];
      if (entry) {
        entry.onDuty = !entry.onDuty;
        entry.status = entry.onDuty ? "attended" : "excluded";
        if (entry.onDuty && (!entry.role || entry.role.includes("輪休"))) {
          entry.role = state.draft.dutyTeams[tIdx].teamId.startsWith("mc") ? "輪值司儀" : "當值支援";
        } else if (!entry.onDuty) {
          entry.role = "本場輪休";
        }
        render();
      }
      return;
    }

    if (action === "open-add-roster-member-sheet" && state.draft) {
      const tIdx = Number(target.dataset.teamIdx);
      const team = state.draft.dutyTeams[tIdx];
      const canonicalTeam = team ? displayTeamName(team.teamName, team.teamId) : "";
      const existingIds = new Set(team ? team.members.map((m) => m.id) : []);
      const teamUnassigned = team ? state.members.filter((m) => m.team === canonicalTeam && !existingIds.has(m.id)) : [];
      state.sheetStack = [];
      state.modal = {
        type: "add-roster-member",
        teamIdx: tIdx,
        data: {
          filters: defaultSmartFilters({ team: teamUnassigned.length > 0 ? canonicalTeam : "All" }),
          query: "",
          memberId: "",
          role: ""
        }
      };
      renderModal();
      return;
    }

    if (action === "modal-pick-member" && state.modal && state.modal.type === "add-roster-member") {
      const mid = target.dataset.memberId;
      state.modal.data.memberId = mid;
      const listEl = document.getElementById("unified-picker-list");
      if (listEl) {
        listEl.querySelectorAll(".picker-row").forEach((row) => {
          const on = row.dataset.memberId === mid;
          row.classList.toggle("selected", on);
          row.setAttribute("aria-selected", String(on));
          const chk = row.querySelector(".picker-check");
          if (chk) chk.classList.toggle("is-checked", on);
        });
        const confirmBtn = document.querySelector('[data-action="modal-add-roster-member"]');
        if (confirmBtn) confirmBtn.disabled = !mid;
      } else {
        renderModal();
      }
      return;
    }

    if (action === "modal-add-roster-member" && state.modal && state.draft) {
      const { teamIdx, data } = state.modal;
      if (!data.memberId) return;
      const m = getMember(data.memberId);
      state.draft.dutyTeams[teamIdx].members.unshift({
        id: data.memberId,
        role: (data.role || "").trim() || (m && m.role !== "組員" ? m.role : "當值支援"),
        onDuty: true,
        status: "attended"
      });
      state.modal = null;
      render();
      showToast(`Added ${data.memberId}`);
      return;
    }

    if (action === "open-add-team-sheet" && state.draft) {
      state.modal = { type: "add-team", data: { teamId: "" } };
      renderModal();
      return;
    }

    if (action === "modal-add-team" && state.modal && state.draft) {
      const tm = TEAMS.find((t) => t.id === state.modal.data.teamId);
      if (tm) {
        const members = state.members.filter((m) => m.team === tm.name).map((m, idx) => ({
          id: m.id,
          role: idx < 4 ? (m.role !== "組員" ? m.role : "當值支援") : "本場輪休",
          onDuty: idx < 4,
          status: idx < 4 ? "attended" : "excluded"
        }));
        state.draft.dutyTeams.push({
          teamId: tm.id,
          teamName: tm.name,
          coLeads: tm.leads.join("、"),
          members
        });
        showToast(`Added ${tm.name}`);
      }
      state.modal = null;
      render();
      return;
    }

    if (action === "save-duty" && state.draft) {
      const ev = getCurrentEvent();
      recordEventSnapshot(ev, t("editDutyRoster"));
      ev.dutyTeams = clone(state.draft.dutyTeams);
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      render({ resetScroll: true });
      showToast(t("toastSavedDuty"));
      return;
    }

    // Awardees
    if (action === "start-edit-awardees") {
      const ev = getCurrentEvent();
      state.editMode = "awardees";
      state.draft = { awardRounds: clone(ev.awardRounds || []) };
      state.draftInitialJson = JSON.stringify(state.draft);
      render({ resetScroll: true });
      return;
    }

    if (action === "open-awardee-sheet" && state.draft) {
      const rIdx = Number(target.dataset.round);
      const aIdx = Number(target.dataset.awardee);
      const existing = aIdx >= 0 ? state.draft.awardRounds[rIdx]?.awardees[aIdx] : null;
      state.modal = {
        type: "awardee",
        roundIdx: rIdx,
        awardeeIdx: aIdx,
        data: existing
          ? { cls: existing.cls, name: existing.name, award: getUniversalAwardText(existing), note: sanitizeRareNote(existing.note) }
          : { cls: "", name: "", award: "", note: "" }
      };
      renderModal();
      return;
    }

    if (action === "modal-save-awardee" && state.modal && state.draft) {
      const { roundIdx, awardeeIdx, data } = state.modal;
      if (!data.name.trim() && !data.cls.trim()) {
        showToast("Enter a student name", null, "warn");
        return;
      }
      const round = state.draft.awardRounds[roundIdx];
      if (!round) return;
      const cleanAward = String(data.award || "").trim();
      const cleanNote = sanitizeRareNote(data.note);
      if (awardeeIdx >= 0) {
        Object.assign(round.awardees[awardeeIdx], {
          cls: data.cls.trim(),
          name: data.name.trim(),
          award: cleanAward,
          subject: cleanAward,
          level: "",
          note: cleanNote
        });
      } else {
        round.awardees.push({
          id: "aw-" + Date.now(),
          cls: data.cls.trim(),
          name: data.name.trim(),
          award: cleanAward,
          subject: cleanAward,
          level: "",
          note: cleanNote,
          status: "pending"
        });
      }
      state.modal = null;
      render();
      return;
    }

    if (action === "modal-remove-awardee" && state.modal && state.draft) {
      const { roundIdx, awardeeIdx } = state.modal;
      if (awardeeIdx >= 0) {
        state.draft.awardRounds[roundIdx].awardees.splice(awardeeIdx, 1);
      }
      state.modal = null;
      render();
      return;
    }

    if (action === "open-round-sheet" && state.draft) {
      const rIdx = Number(target.dataset.round);
      const existing = rIdx >= 0 ? state.draft.awardRounds[rIdx] : null;
      state.modal = {
        type: "round",
        roundIdx: rIdx,
        data: { title: existing ? existing.title : `Round ${state.draft.awardRounds.length + 1}` }
      };
      renderModal();
      return;
    }

    if (action === "modal-save-round" && state.modal && state.draft) {
      const title = state.modal.data.title.trim();
      if (!title) {
        showToast("Enter a round title");
        return;
      }
      if (state.modal.roundIdx >= 0) {
        state.draft.awardRounds[state.modal.roundIdx].title = title;
      } else {
        state.draft.awardRounds.push({
          id: "r-" + Date.now(),
          title,
          leadIn: "",
          note: "",
          awardees: []
        });
      }
      state.modal = null;
      render();
      return;
    }

    if (action === "modal-remove-round" && state.modal && state.draft) {
      if (state.modal.roundIdx >= 0) {
        state.draft.awardRounds.splice(state.modal.roundIdx, 1);
      }
      state.modal = null;
      render();
      return;
    }

    if (action === "open-bulk-paste-sheet" && state.draft) {
      state.modal = {
        type: "bulk-paste",
        data: { roundIdx: state.draft.awardRounds.length ? 0 : -1, raw: "" }
      };
      renderModal();
      return;
    }

    if (action === "modal-import-awardees" && state.modal && state.draft) {
      const raw = String(state.modal.data.raw || "").trim();
      if (!raw) {
        showToast("Paste at least one line first");
        return;
      }
      let rIdx = Number(state.modal.data.roundIdx);
      if (rIdx < 0 || !state.draft.awardRounds[rIdx]) {
        state.draft.awardRounds.push({ id: "r-" + Date.now(), title: "Round 1", leadIn: "", note: "", awardees: [] });
        rIdx = state.draft.awardRounds.length - 1;
      }
      const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      let added = 0;
      lines.forEach((line) => {
        const parts = line.split(/[,，\t]+/).map((p) => p.trim());
        const head = (parts[0] || "").split(/\s+/);
        const cls = head.length > 1 ? head[0] : "";
        const name = head.length > 1 ? head.slice(1).join(" ") : (head[0] || "");
        if (!name) return;
        state.draft.awardRounds[rIdx].awardees.push({
          id: "aw-" + Date.now() + "-" + added,
          cls,
          name,
          subject: parts[1] || "",
          level: parts[2] || "",
          note: parts[3] || "",
          status: "pending"
        });
        added += 1;
      });
      state.modal = null;
      render();
      showToast(`Imported ${added} awardee${added === 1 ? "" : "s"}`);
      return;
    }

    if (action === "save-awardees" && state.draft) {
      const ev = getCurrentEvent();
      recordEventSnapshot(ev, t("editAwardees"));
      ev.awardRounds = clone(state.draft.awardRounds);
      dispatchBackend({
        type: "UPDATE_AWARDEES",
        actorId: getCurrentActorId(),
        eventId: ev.id,
        awardRounds: ev.awardRounds
      });
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      render({ resetScroll: true });
      showToast(t("toastSavedAwardees"));
      return;
    }

    // Guests
    if (action === "start-edit-guests") {
      const ev = getCurrentEvent();
      state.editMode = "guests";
      state.draft = { guests: clone(ev.guests || []) };
      state.draftInitialJson = JSON.stringify(state.draft);
      render({ resetScroll: true });
      return;
    }

    if (action === "open-guest-sheet-new" && state.draft) {
      state.modal = { type: "guest", guestIdx: -1, data: { name: "", title: "", role: "頒獎嘉賓" } };
      renderModal();
      return;
    }

    if (action === "open-guest-sheet" && state.draft) {
      const gIdx = Number(target.dataset.guest);
      const g = state.draft.guests[gIdx];
      if (!g) return;
      state.modal = { type: "guest", guestIdx: gIdx, data: { name: g.name, title: g.title, role: g.role } };
      renderModal();
      return;
    }

    if (action === "modal-save-guest" && state.modal && state.draft) {
      const d = state.modal.data;
      if (!d.name.trim()) {
        showToast("Enter a guest name");
        return;
      }
      if (state.modal.guestIdx >= 0) {
        Object.assign(state.draft.guests[state.modal.guestIdx], {
          name: d.name.trim(),
          title: d.title.trim(),
          role: d.role.trim()
        });
      } else {
        state.draft.guests.push({ name: d.name.trim(), title: d.title.trim(), role: d.role.trim(), arrived: false });
      }
      state.modal = null;
      render();
      return;
    }

    if (action === "modal-remove-guest" && state.modal && state.draft) {
      if (state.modal.guestIdx >= 0) state.draft.guests.splice(state.modal.guestIdx, 1);
      state.modal = null;
      render();
      return;
    }

    if (action === "save-guests" && state.draft) {
      const ev = getCurrentEvent();
      recordEventSnapshot(ev, t("editGuests"));
      ev.guests = clone(state.draft.guests).filter((g) => g.name.trim());
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      render({ resetScroll: true });
      showToast(t("toastSavedGuests"));
      return;
    }

    // Script (Flexible Block Editor with Speaker Attribution)
    if (action === "start-edit-script") {
      const ev = getCurrentEvent();
      state.editMode = "script";
      state.draft = { blocks: clone(getScriptBlocks(ev)) };
      state.draftInitialJson = JSON.stringify(state.draft);
      render({ resetScroll: true });
      return;
    }

    if (action === "draft-add-script-line" && state.draft) {
      const blocks = state.draft.blocks;
      const closeIdx = blocks.findIndex((b) => b.id === "blk-closing");
      const newBlk = { id: "blk-line-" + Date.now(), type: "line", label: "Spoken Line", text: "", removable: true };
      if (closeIdx >= 0) blocks.splice(closeIdx, 0, newBlk);
      else blocks.push(newBlk);
      render();
      return;
    }

    if (action === "draft-add-script-stage" && state.draft) {
      const blocks = state.draft.blocks;
      const closeIdx = blocks.findIndex((b) => b.id === "blk-closing");
      const newBlk = { id: "blk-stage-" + Date.now(), type: "stage", text: "", removable: true };
      if (closeIdx >= 0) blocks.splice(closeIdx, 0, newBlk);
      else blocks.push(newBlk);
      render();
      return;
    }

    if (action === "draft-remove-script-block" && state.draft) {
      const idx = Number(target.dataset.blockIdx);
      if (state.draft.blocks[idx]?.removable) {
        state.draft.blocks.splice(idx, 1);
        render();
      }
      return;
    }

    if (action === "save-script" && state.draft) {
      const ev = getCurrentEvent();
      recordEventSnapshot(ev, t("editScript"));
      const blocks = clone(state.draft.blocks);
      ev.script = {
        ...(ev.script || {}),
        blocks
      };
      if (ev.awardRounds) {
        blocks.forEach((b) => {
          if (b.type === "round") {
            const r = ev.awardRounds.find((x) => x.id === b.roundId);
            if (r) r.leadIn = b.text;
          }
        });
      }
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      render({ resetScroll: true });
      showToast(t("toastSavedScript"));
      return;
    }

    // Shifts & Zones
    if (action === "start-edit-shifts") {
      const ev = getCurrentEvent();
      state.editMode = "shifts";
      state.draft = {
        dayShifts: ev.dayShifts ? clone(ev.dayShifts) : null,
        poolShifts: ev.poolShifts ? clone(ev.poolShifts) : null
      };
      state.draftInitialJson = JSON.stringify(state.draft);
      render({ resetScroll: true });
      return;
    }

    if (action === "open-shift-sheet-new" && state.draft) {
      const isDay = Boolean(state.draft.dayShifts);
      const shIdx = isDay ? Math.max(0, state.draft.dayShifts.findIndex((d) => d.id === state.infoDayShiftId)) : 0;
      state.modal = {
        type: "shift",
        shiftKind: isDay ? "day" : "pool",
        shiftIdx: shIdx,
        itemIdx: -1,
        data: {
          title: "",
          time: isDay ? "08:00–12:00" : "08:00–09:30",
          venue: "校門",
          target: 6,
          contactId: "4D21",
          desc: "",
          authorityText: ""
        }
      };
      renderModal();
      return;
    }

    if (action === "open-shift-sheet" && state.draft) {
      const kind = target.dataset.shiftKind;
      const shIdx = Number(target.dataset.shiftIdx);
      const itemIdx = Number(target.dataset.itemIdx);
      const item = kind === "day" ? state.draft.dayShifts[shIdx].zones[itemIdx] : state.draft.poolShifts[itemIdx];
      if (!item) return;
      state.modal = {
        type: "shift",
        shiftKind: kind,
        shiftIdx: shIdx,
        itemIdx,
        data: {
          title: item.title || "",
          time: item.time || "",
          venue: item.venue || "",
          target: item.target || 6,
          contactId: item.contactId || "4D21",
          desc: item.desc || "",
          authorityText: (item.authority || []).join("\n")
        }
      };
      renderModal();
      return;
    }

    if (action === "modal-save-shift" && state.modal && state.draft) {
      const { shiftKind, shiftIdx, itemIdx, data } = state.modal;
      if (!data.title.trim()) {
        showToast("Enter a shift title");
        return;
      }
      const contactMem = getMember(data.contactId);
      const payload = {
        title: data.title.trim(),
        time: data.time.trim(),
        venue: data.venue.trim(),
        target: Math.max(1, Number(data.target) || 1),
        contactId: data.contactId,
        contact: contactMem ? `${contactMem.id} ${contactMem.name}` : data.contactId,
        desc: data.desc.trim(),
        authority: String(data.authorityText || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
      };
      if (shiftKind === "day" && state.draft.dayShifts) {
        if (itemIdx >= 0) Object.assign(state.draft.dayShifts[shiftIdx].zones[itemIdx], payload);
        else state.draft.dayShifts[shiftIdx].zones.push({ id: "zone-" + Date.now(), claimedIds: [], ...payload });
      } else {
        if (!state.draft.poolShifts) state.draft.poolShifts = [];
        if (itemIdx >= 0) Object.assign(state.draft.poolShifts[itemIdx], payload);
        else state.draft.poolShifts.push({ id: "pool-" + Date.now(), claimedIds: [], leaveIds: [], ...payload });
      }
      state.modal = null;
      render();
      return;
    }

    if (action === "modal-remove-shift" && state.modal && state.draft) {
      const { shiftKind, shiftIdx, itemIdx } = state.modal;
      if (itemIdx >= 0) {
        if (shiftKind === "day" && state.draft.dayShifts) state.draft.dayShifts[shiftIdx].zones.splice(itemIdx, 1);
        if (shiftKind === "pool" && state.draft.poolShifts) state.draft.poolShifts.splice(itemIdx, 1);
      }
      state.modal = null;
      render();
      return;
    }

    if (action === "save-shifts" && state.draft) {
      const ev = getCurrentEvent();
      recordEventSnapshot(ev, t("editShiftsZones"));
      if (state.draft.dayShifts) ev.dayShifts = clone(state.draft.dayShifts);
      if (state.draft.poolShifts) ev.poolShifts = clone(state.draft.poolShifts);
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      render({ resetScroll: true });
      showToast(t("toastSavedShifts"));
      return;
    }

    // Notices
    if (action === "start-edit-notices") {
      const ev = getCurrentEvent();
      state.editMode = "notices";
      state.draft = {
        noticeFields: clone(ev.noticeFields || { time: ev.assembly, venue: ev.venue, contact: ev.lead })
      };
      state.draftInitialJson = JSON.stringify(state.draft);
      render({ resetScroll: true });
      return;
    }

    if (action === "save-notices" && state.draft) {
      const ev = getCurrentEvent();
      recordEventSnapshot(ev, t("editNoticeDetails"));
      ev.noticeFields = clone(state.draft.noticeFields);
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      render({ resetScroll: true });
      showToast(t("toastSavedNotices"));
      return;
    }

    // v2.7 Edit Members Roster + Structured Teacher Add + New-Year eClass CSV Rollover (#B1, #B2, #B3, #B6, #B9, #B12)
    if (action === "start-edit-members" && canManageEvents()) {
      state.editMode = "members";
      state.draft = {
        members: clone(state.members),
        toPlaceStudents: clone(state.toPlaceStudents || []),
        teachers: clone(state.teachers),
        newStudent: { id: "", name: "", team: TEAMS[0].name, rank: "member" },
        newTeacher: { code: "", name: "", position: "teacher", kind: "ca" }
      };
      state.draftInitialJson = JSON.stringify(state.draft);
      render({ resetScroll: true });
      return;
    }

    if (action === "draft-add-student" && state.editMode === "members" && state.draft) {
      const rawId = String(state.draft.newStudent?.id || "").trim().toUpperCase().replace(/\s+/g, "");
      const rawName = String(state.draft.newStudent?.name || "").trim();
      if (!rawId || !rawName) {
        showToast(t("toastEnterStudentCode"), null, "warn");
        return;
      }
      if (state.draft.members.some((m) => m.id === rawId) || (state.draft.toPlaceStudents || []).some((m) => m.id === rawId)) {
        showToast(t("toastMemberExists", { code: rawId }), null, "warn");
        return;
      }
      const mCls = rawId.slice(0, 2) || "3A";
      const mNo = Number(rawId.slice(2)) || 1;
      const chosenTeam = state.draft.newStudent?.team || TEAMS[0].name;
      const rankKey = chosenTeam === "主席" ? "chair" : (state.draft.newStudent?.rank || "member");
      const roleMap = {
        chair: { role: "主席", adminRole: "Event Lead" },
        teamlead: { role: "正隊長", adminRole: "Co-Lead" },
        deputy: { role: "副隊長", adminRole: "Co-Lead" },
        member: { role: "組員", adminRole: "Member" }
      };
      const rm = roleMap[rankKey] || roleMap.member;
      state.draft.members.unshift({
        id: rawId,
        cls: mCls,
        no: mNo,
        name: rawName,
        team: chosenTeam,
        role: rm.role,
        adminRole: rm.adminRole,
        attendanceCount: 0,
        campusTour: false,
        growthLogged: false,
        ledEvent: false
      });
      state.draft.newStudent = { id: "", name: "", team: chosenTeam, rank: "member" };
      render();
      showToast(t("toastAddedCode", { code: rawId }));
      return;
    }

    if (action === "draft-remove-student" && state.editMode === "members" && state.draft) {
      const mid = target.dataset.memberId;
      state.draft.members = state.draft.members.filter((m) => m.id !== mid);
      render();
      return;
    }

    if (action === "draft-remove-toplace" && state.editMode === "members" && state.draft) {
      const mid = target.dataset.memberId;
      state.draft.toPlaceStudents = (state.draft.toPlaceStudents || []).filter((m) => m.id !== mid);
      render();
      return;
    }

    if (action === "draft-set-teacher-kind" && state.editMode === "members" && state.draft) {
      if (!state.draft.newTeacher) state.draft.newTeacher = { code: "", name: "", position: "teacher", kind: "ca" };
      state.draft.newTeacher.kind = target.dataset.kind === "host" ? "host" : "ca";
      render();
      return;
    }

    if (action === "draft-add-ca-teacher" && state.editMode === "members" && state.draft) {
      const nt = state.draft.newTeacher || { code: "", name: "", position: "teacher", kind: "ca" };
      const code = String(nt.code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!code) {
        showToast(t("toastEnterTeacherCode"), null, "warn");
        return;
      }
      const isCa = nt.kind !== "host";
      const formattedName = nt.name && nt.name.trim()
        ? formatTeacherDisplayName(nt.name, nt.position || "teacher")
        : formatTeacherDisplayName(code, nt.position || "teacher");
      const existing = state.draft.teachers.find((x) => x.code === code);
      if (existing) {
        existing.name = formattedName || existing.name;
        existing.role = isCa ? "CA Teacher" : "Host Teacher";
        existing.department = isCa ? "Courtesy Ambassadors" : "Teaching Staff";
      } else {
        state.draft.teachers.push({
          code,
          name: formattedName,
          englishName: code,
          role: isCa ? "CA Teacher" : "Host Teacher",
          department: isCa ? "Courtesy Ambassadors" : "Teaching Staff",
          avatar: formattedName[0] || code[0]
        });
      }
      state.draft.newTeacher = { code: "", name: "", position: "teacher", kind: nt.kind };
      render();
      showToast(t("toastAddedCode", { code }));
      return;
    }

    if (action === "draft-remove-ca-teacher" && state.editMode === "members" && state.draft) {
      const code = target.dataset.code;
      const caCount = state.draft.teachers.filter((x) => isInternalCaTeacher(x)).length;
      if (caCount <= 1) return;
      const hit = state.draft.teachers.find((x) => x.code === code);
      if (hit) {
        hit.role = "Host Teacher";
        hit.department = "Teaching Staff";
      }
      render();
      return;
    }

    if (action === "draft-remove-host-teacher" && state.editMode === "members" && state.draft) {
      const code = target.dataset.code;
      state.draft.teachers = state.draft.teachers.filter((x) => x.code !== code);
      render();
      return;
    }

    // #B6 New-Year eClass CSV Rollover Sheet Actions
    if (action === "open-csv-import" && state.editMode === "members" && state.draft) {
      state.sheetStack = [];
      state.modal = { type: "csv-import", data: { raw: "", mode: "replace" } };
      renderModal();
      return;
    }

    if (action === "csv-load-sample" && state.modal && state.modal.type === "csv-import") {
      state.modal.data.raw = SAMPLE_ECLASS_CSV;
      renderModal();
      return;
    }

    if (action === "csv-set-mode" && state.modal && state.modal.type === "csv-import") {
      state.modal.data.mode = target.dataset.mode === "merge" ? "merge" : "replace";
      renderModal();
      return;
    }

    if (action === "csv-clear-all-students" && state.editMode === "members" && state.draft) {
      const count = state.draft.members.length;
      openConfirmDialog({
        title: t("clearStudentsTitle"),
        msg: t("clearStudentsMsg", { n: count }),
        confirmLabel: t("delete"),
        cancelLabel: t("cancel"),
        danger: true,
        onConfirm: () => {
          if (state.draft) {
            state.draft.members = [];
            state.draft.toPlaceStudents = [];
            render();
            showToast(t("toastMembersSaved"));
          }
        }
      });
      return;
    }

    if (action === "csv-confirm-import" && state.modal && state.modal.type === "csv-import" && state.editMode === "members" && state.draft) {
      const parsed = parseEclassCsv(state.modal.data.raw);
      const mode = state.modal.data.mode || "replace";
      if (!parsed.length) return;
      const runImport = () => {
        if (!state.draft) return;
        if (mode === "replace") {
          state.draft.members = [];
          state.draft.toPlaceStudents = parsed.map((st) => ({ ...st, pendingRank: "member" }));
        } else {
          const existingIds = new Set([
            ...state.draft.members.map((m) => m.id),
            ...(state.draft.toPlaceStudents || []).map((m) => m.id)
          ]);
          const fresh = parsed.filter((st) => !existingIds.has(st.id)).map((st) => ({ ...st, pendingRank: "member" }));
          state.draft.toPlaceStudents = [...fresh, ...(state.draft.toPlaceStudents || [])];
        }
        state.modal = null;
        render();
        showToast(t("toastImportedStudents", { n: parsed.length }));
      };

      if (mode === "replace" && state.draft.members.length > 0) {
        const oldCount = state.draft.members.length;
        openConfirmDialog({
          title: t("replaceRosterTitle"),
          msg: t("replaceRosterMsg", { old: oldCount, n: parsed.length }),
          confirmLabel: t("replaceRosterBtn"),
          cancelLabel: t("cancel"),
          danger: true,
          onConfirm: runImport
        });
      } else {
        runImport();
      }
      return;
    }

    if (action === "save-members" && state.editMode === "members" && state.draft) {
      state.members = clone(state.draft.members);
      state.toPlaceStudents = clone(state.draft.toPlaceStudents || []);
      state.teachers = clone(state.draft.teachers);
      // #B12 Clean up stale ev.leadIds references while preserving at least 1 Chair when available
      const validIds = new Set(state.members.map((m) => m.id));
      const fallbackChair = state.members.find((m) => m.team === "主席")?.id || state.members[0]?.id || "";
      state.events.forEach((ev) => {
        const cleaned = getEventLeadIds(ev).filter((id) => validIds.has(id));
        if (cleaned.length) {
          ev.leadIds = cleaned;
          ev.leadId = cleaned[0];
        } else if (fallbackChair) {
          ev.leadIds = [fallbackChair];
          ev.leadId = fallbackChair;
        }
      });
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      render({ resetScroll: true });
      showToast(t("toastMembersSaved"));
      return;
    }

    // ===== 1-TAP OPERATIONAL ACTIONS =====

    if (action === "toggle-guest") {
      const ev = getCurrentEvent();
      const g = ev.guests[Number(target.dataset.guest)];
      if (g) {
        const prev = g.arrived;
        g.arrived = !prev;
        render();
        showToast(`${g.name}: ${g.arrived ? "Seated" : "Expected"}`, () => {
          g.arrived = prev;
          render();
        });
      }
      return;
    }

    if (action === "cycle-awardee") {
      const ev = getCurrentEvent();
      const aw = ev.awardRounds[Number(target.dataset.round)].awardees[Number(target.dataset.awardee)];
      if (aw && aw.status !== "deferred") {
        const prev = aw.status;
        const order = { arrived: "absent", absent: "arrived", pending: "arrived" };
        aw.status = order[aw.status] || "arrived";
        render();
        showToast(`${aw.name}: ${aw.status === "arrived" ? "Arrived" : "Absent"}`, () => {
          aw.status = prev;
          render();
        });
      }
      return;
    }

    if (action === "open-infoday-shift") {
      state.infoDayShiftId = target.dataset.shift;
      const ev = getCurrentEvent();
      const sh = (ev?.dayShifts || []).find((d) => d.id === state.infoDayShiftId);
      if (sh && sh.zones.length) state.selectedCardZoneId = sh.zones[0].id;
      state.screen = "shifts";
      render({ resetScroll: true });
      return;
    }

    if (action === "claim-pool") {
      const ev = state.events.find((x) => x.id === target.dataset.event);
      const shift = ev.poolShifts.find((s) => s.id === target.dataset.shift);
      const actorId = getCurrentActorId();
      const idx = shift.claimedIds.indexOf(actorId);
      if (idx >= 0) {
        shift.claimedIds.splice(idx, 1);
        dispatchBackend({ type: "DROP_POOL_SHIFT", actorId, eventId: ev.id, sessionId: "main", zoneId: shift.id });
        render();
        showToast(`Dropped shift (${shift.claimedIds.length}/${shift.target})`, () => {
          shift.claimedIds.push(actorId);
          dispatchBackend({ type: "CLAIM_POOL_SHIFT", actorId, eventId: ev.id, sessionId: "main", zoneId: shift.id });
          render();
        });
      } else {
        shift.leaveIds = (shift.leaveIds || []).filter((x) => x !== actorId);
        shift.claimedIds.push(actorId);
        dispatchBackend({ type: "CLAIM_POOL_SHIFT", actorId, eventId: ev.id, sessionId: "main", zoneId: shift.id });
        render();
        showToast(`Claimed shift (${shift.claimedIds.length}/${shift.target})`);
      }
      return;
    }

    if (action === "toggle-pool-leave") {
      const ev = state.events.find((x) => x.id === target.dataset.event);
      const shift = ev.poolShifts.find((s) => s.id === target.dataset.shift);
      const actorId = getCurrentActorId();
      if (!shift.leaveIds) shift.leaveIds = [];
      if (shift.leaveIds.includes(actorId)) {
        shift.leaveIds = shift.leaveIds.filter((x) => x !== actorId);
        if (!shift.claimedIds.includes(actorId)) shift.claimedIds.push(actorId);
        render();
        showToast("Resumed duty");
      } else {
        shift.claimedIds = shift.claimedIds.filter((x) => x !== actorId);
        shift.leaveIds.push(actorId);
        dispatchBackend({ type: "REPORT_SELF_LEAVE", actorId, eventId: ev.id, sessionId: "main", leaveCategory: "PERSONAL", reason: "Reported leave" });
        render();
        showToast("Reported leave", () => {
          shift.leaveIds = shift.leaveIds.filter((x) => x !== actorId);
          shift.claimedIds.push(actorId);
          render();
        });
      }
      return;
    }

    if (action === "toggle-zone-claim") {
      const ev = getCurrentEvent();
      const sh = ev.dayShifts.find((d) => d.id === target.dataset.shift);
      const z = sh.zones.find((x) => x.id === target.dataset.zone);
      const actorId = getCurrentActorId();
      const idx = z.claimedIds.indexOf(actorId);
      if (idx >= 0) {
        z.claimedIds.splice(idx, 1);
        render();
        showToast(`Dropped ${z.title}`, () => {
          z.claimedIds.push(actorId);
          render();
        });
      } else {
        const conflict = sh.zones.find((other) => other.id !== z.id && other.claimedIds.includes(actorId));
        if (conflict) {
          showToast(`Already claimed ${conflict.title} in this session`);
          return;
        }
        z.claimedIds.push(actorId);
        render();
        showToast(`Claimed ${z.title}`);
      }
      return;
    }

    if (action === "open-infoday-card" || action === "open-zone-detail") {
      const kind = target.dataset.shiftKind || "day";
      const shiftId = target.dataset.shiftId || target.dataset.shift || "";
      const zoneId = target.dataset.zoneId || target.dataset.zone || "";
      if (kind === "day" && shiftId) state.infoDayShiftId = shiftId;
      if (zoneId) state.selectedCardZoneId = zoneId;
      state.cardReturnScreen = "shifts";
      state.editMode = null;
      state.draft = null;
      state.screen = "card";
      render({ resetScroll: true });
      return;
    }

    // #D3 Inside Zone Detail / Duty Card: Edit Zone (ALL Event Leads, CA Teachers, Zone Lead)
    if (action === "start-edit-card") {
      const ev = getCurrentEvent();
      const resolved = resolveActiveCardZone(ev);
      if (!resolved || !canEditZoneDetail(ev, resolved.item)) return;
      const it = resolved.item;
      state.editMode = "card";
      state.draft = {
        kind: resolved.kind,
        shiftId: resolved.shift ? resolved.shift.id : "",
        zoneId: it.id,
        title: it.title || "",
        time: it.time || "",
        venue: it.venue || "",
        target: Number(it.target) || 6,
        contactId: it.contactId || "",
        desc: it.desc || "",
        authority: Array.isArray(it.authority) ? [...it.authority] : []
      };
      state.draftInitialJson = JSON.stringify(state.draft);
      render({ resetScroll: true });
      return;
    }

    if (action === "zone-draft-add-rule" && state.editMode === "card" && state.draft) {
      if (!Array.isArray(state.draft.authority)) state.draft.authority = [];
      state.draft.authority.push("");
      render();
      return;
    }

    if (action === "zone-draft-remove-rule" && state.editMode === "card" && state.draft) {
      const rIdx = Number(target.dataset.ruleIdx);
      if (Array.isArray(state.draft.authority) && rIdx >= 0) {
        state.draft.authority.splice(rIdx, 1);
        render();
      }
      return;
    }

    if (action === "save-card-zone" && state.editMode === "card" && state.draft) {
      const ev = getCurrentEvent();
      const d = state.draft;
      const resolved = resolveActiveCardZone(ev);
      if (ev && resolved && resolved.item) {
        recordEventSnapshot(ev, t("editZone"));
        const it = resolved.item;
        const contactMem = d.contactId ? (getMember(d.contactId) || SEED_MEMBERS_BY_ID.get(d.contactId)) : null;
        it.title = String(d.title || "").trim() || it.title;
        it.time = String(d.time || "").trim();
        it.venue = String(d.venue || "").trim();
        it.target = Math.max(1, Number(d.target) || 1);
        it.contactId = d.contactId || "";
        it.contact = contactMem ? `${contactMem.id} ${contactMem.name}` : "";
        it.desc = String(d.desc || "").trim();
        it.authority = (d.authority || []).map((s) => String(s || "").trim()).filter(Boolean);
      }
      state.editMode = null;
      state.draft = null;
      state.draftInitialJson = "";
      render({ resetScroll: true });
      showToast(t("toastZoneSaved"));
      return;
    }

    if (action === "toggle-zone-leave") {
      const ev = getCurrentEvent();
      const resolved = resolveActiveCardZone(ev);
      if (!ev || !resolved || !resolved.item) return;
      const it = resolved.item;
      const actorId = getCurrentActorId();
      if (!Array.isArray(it.leaveIds)) it.leaveIds = [];
      if (!Array.isArray(it.claimedIds)) it.claimedIds = [];
      if (it.leaveIds.includes(actorId)) {
        it.leaveIds = it.leaveIds.filter((x) => x !== actorId);
        if (!it.claimedIds.includes(actorId)) it.claimedIds.push(actorId);
        render();
        showToast(t("toastDutyResumed", { title: it.title }));
      } else {
        it.claimedIds = it.claimedIds.filter((x) => x !== actorId);
        it.leaveIds.push(actorId);
        dispatchBackend({
          type: "REPORT_SELF_LEAVE",
          actorId,
          eventId: ev.id,
          sessionId: resolved.shift ? resolved.shift.id : "main",
          leaveCategory: "PERSONAL",
          reason: "Reported leave"
        });
        render();
        showToast(t("toastLeaveReported", { title: it.title }), () => {
          it.leaveIds = it.leaveIds.filter((x) => x !== actorId);
          if (!it.claimedIds.includes(actorId)) it.claimedIds.push(actorId);
          render();
        });
      }
      return;
    }

    // #C4 Outside Shifts & Zones: Teacher/Lead Multi-Choice People Picker & Member/Co-Lead 1-Tap Join
    if (action === "open-zone-people-picker" && canManageEvents()) {
      const ev = getCurrentEvent();
      const kind = target.dataset.shiftKind || "pool";
      const shiftId = target.dataset.shiftId || "";
      const zoneId = target.dataset.zoneId || "";
      let item = null;
      if (ev) {
        if (kind === "day" && ev.dayShifts) {
          const sh = ev.dayShifts.find((d) => d.id === shiftId) || ev.dayShifts[0];
          item = sh?.zones?.find((z) => z.id === zoneId) || null;
        } else if (ev.poolShifts) {
          item = ev.poolShifts.find((s) => s.id === zoneId) || null;
        }
      }
      if (!item) return;
      const currentAssigned = Array.from(new Set(item.claimedIds || []));
      state.sheetStack = [];
      state.modal = {
        type: "zone-people-picker",
        eventId: ev.id,
        kind,
        shiftId,
        zoneId,
        zoneTitle: item.title || "",
        zoneTarget: Math.max(0, Number(item.target) || 0),
        data: {
          selectedIds: currentAssigned,
          filters: defaultSmartFilters(),
          query: ""
        }
      };
      renderModal();
      return;
    }

    if (action === "zpp-toggle-member" && state.modal && state.modal.type === "zone-people-picker") {
      const mid = target.dataset.memberId;
      const arr = state.modal.data.selectedIds;
      const idx = arr.indexOf(mid);
      const isNowSelected = idx < 0;
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(mid);
      // In-place update so checkmark, row highlight, and visual mix bars animate smoothly
      target.classList.toggle("selected", isNowSelected);
      target.setAttribute("aria-selected", String(isNowSelected));
      const chk = target.querySelector(".picker-check");
      if (chk) chk.classList.toggle("is-checked", isNowSelected);
      updatePickerMixVisualInPlace(arr, state.modal.zoneTarget || 0);
      return;
    }

    if (action === "zpp-save" && state.modal && state.modal.type === "zone-people-picker") {
      const { eventId, kind, shiftId, zoneId, data } = state.modal;
      const ev = state.events.find((e) => e.id === eventId) || getCurrentEvent();
      let item = null;
      if (ev) {
        if (kind === "day" && ev.dayShifts) {
          const sh = ev.dayShifts.find((d) => d.id === shiftId) || ev.dayShifts[0];
          item = sh?.zones?.find((z) => z.id === zoneId) || null;
        } else if (ev.poolShifts) {
          item = ev.poolShifts.find((s) => s.id === zoneId) || null;
        }
      }
      if (item) {
        const nextIds = Array.from(new Set(data.selectedIds || []));
        if (item.contactId && !nextIds.includes(item.contactId)) {
          item.contactId = "";
          item.contact = "";
        }
        item.claimedIds = nextIds;
        if (Array.isArray(item.leaveIds)) {
          item.leaveIds = item.leaveIds.filter((id) => !nextIds.includes(id));
        }
      }
      state.modal = null;
      render();
      showToast(t("toastZoneMembersSaved"));
      return;
    }

    if (action === "toggle-zone-join") {
      const ev = getCurrentEvent();
      const kind = target.dataset.shiftKind || "pool";
      const shiftId = target.dataset.shiftId || "";
      const zoneId = target.dataset.zoneId || "";
      const actorId = getCurrentActorId();
      if (!ev || !actorId) return;
      if (kind === "day" && ev.dayShifts) {
        const sh = ev.dayShifts.find((d) => d.id === shiftId) || ev.dayShifts[0];
        const z = sh?.zones?.find((x) => x.id === zoneId);
        if (!z) return;
        if (!Array.isArray(z.claimedIds)) z.claimedIds = [];
        const assigned = Array.from(new Set(z.claimedIds));
        const alreadyIn = z.claimedIds.includes(actorId);
        if (alreadyIn) {
          z.claimedIds = z.claimedIds.filter((x) => x !== actorId);
          render();
          showToast(t("toastShiftDropped", { title: z.title }), () => {
            if (!z.claimedIds.includes(actorId)) z.claimedIds.push(actorId);
            render();
          });
        } else {
          if (assigned.length >= (Number(z.target) || 1)) return;
          const conflict = sh.zones.find((other) => other.id !== z.id && (other.claimedIds || []).includes(actorId));
          if (conflict) {
            showToast(`Already joined ${conflict.title} in this session`, null, "warn");
            return;
          }
          z.leaveIds = (z.leaveIds || []).filter((x) => x !== actorId);
          z.claimedIds.push(actorId);
          render();
          showToast(t("toastShiftClaimed", { title: z.title }), () => {
            z.claimedIds = z.claimedIds.filter((x) => x !== actorId);
            render();
          });
        }
      } else if (ev.poolShifts) {
        const shift = ev.poolShifts.find((s) => s.id === zoneId);
        if (!shift) return;
        if (!Array.isArray(shift.claimedIds)) shift.claimedIds = [];
        const assigned = Array.from(new Set(shift.claimedIds));
        const alreadyIn = shift.claimedIds.includes(actorId);
        if (alreadyIn) {
          shift.claimedIds = shift.claimedIds.filter((x) => x !== actorId);
          dispatchBackend({ type: "DROP_POOL_SHIFT", actorId, eventId: ev.id, sessionId: "main", zoneId: shift.id });
          render();
          showToast(t("toastShiftDropped", { title: shift.title }), () => {
            if (!shift.claimedIds.includes(actorId)) shift.claimedIds.push(actorId);
            dispatchBackend({ type: "CLAIM_POOL_SHIFT", actorId, eventId: ev.id, sessionId: "main", zoneId: shift.id });
            render();
          });
        } else {
          if (assigned.length >= (Number(shift.target) || 1)) return;
          shift.leaveIds = (shift.leaveIds || []).filter((x) => x !== actorId);
          shift.claimedIds.push(actorId);
          dispatchBackend({ type: "CLAIM_POOL_SHIFT", actorId, eventId: ev.id, sessionId: "main", zoneId: shift.id });
          render();
          showToast(t("toastShiftClaimed", { title: shift.title }), () => {
            shift.claimedIds = shift.claimedIds.filter((x) => x !== actorId);
            dispatchBackend({ type: "DROP_POOL_SHIFT", actorId, eventId: ev.id, sessionId: "main", zoneId: shift.id });
            render();
          });
        }
      }
      return;
    }

    // ===== UNIFIED DEBRIEF ACTIONS =====

    if (action === "toggle-growth") {
      const sk = target.dataset.skill;
      const idx = state.checkout.growth.indexOf(sk);
      if (idx >= 0) state.checkout.growth.splice(idx, 1);
      else state.checkout.growth.push(sk);
      render();
      return;
    }

    if (action === "set-praise-tag") {
      state.checkout.praiseTag = target.dataset.tag;
      render();
      return;
    }

    if (action === "submit-unified-debrief") {
      const ev = state.events.find((x) => x.id === target.dataset.event) || getCurrentEvent();
      const nominee = getMember(state.checkout.nomineeId) || getMember("5B02");
      const actor = getMember(getCurrentActorId()) || getMember("1D06");

      state.praises.unshift({
        id: "pr-" + Date.now(),
        eventId: ev.id,
        eventName: cleanEventTitle(ev),
        nomineeId: nominee.id,
        nomineeName: nominee.name,
        tag: state.checkout.praiseTag,
        byId: actor.id,
        byName: actor.name,
        growth: [...state.checkout.growth],
        smooth: !state.checkout.hasIssue,
        blocker: state.checkout.hasIssue ? state.checkout.blocker.trim() : ""
      });
      if (actor && state.checkout.growth.length > 0) actor.growthLogged = true;

      let loggedCloseout = false;
      if (isTwoStepDebrief()) {
        const keep = state.closeout.keep.trim();
        const fix = state.closeout.fix.trim();
        if (keep || fix) {
          state.issues.push({
            id: "iss-" + Date.now(),
            category: ev.category,
            eventName: cleanEventTitle(ev),
            keep: keep || "整體分工順暢",
            fix: fix || "暫無待改善項目",
            author: getCurrentActorId(),
            date: "2026-12-05"
          });
          loggedCloseout = true;
        }
      }

      dispatchBackend({
        type: "SUBMIT_DEBRIEF_SIGN_OUT",
        actorId: getCurrentActorId(),
        eventId: ev.id,
        skills: [...state.checkout.growth],
        smooth: !state.checkout.hasIssue,
        blocker: state.checkout.hasIssue ? state.checkout.blocker.trim() : "",
        nomineeId: nominee.id,
        praiseTag: state.checkout.praiseTag
      });
      if (loggedCloseout) {
        dispatchBackend({
          type: "SUBMIT_DEBRIEF_CLOSE_OUT",
          actorId: getCurrentActorId(),
          eventId: ev.id,
          keep: state.closeout.keep.trim() || "整體分工順暢",
          fix: state.closeout.fix.trim() || "暫無待改善項目"
        });
      }

      state.checkout.blocker = "";
      state.checkout.hasIssue = false;
      state.closeout.keep = "";
      state.closeout.fix = "";
      state.debriefStep = 1;
      state.debriefTab = "recognitions";
      render({ resetScroll: true });
      showToast(loggedCloseout
        ? `Debrief & close-out submitted · Recognised ${nominee.id}`
        : `Debrief submitted · Recognised ${nominee.id}`);
      return;
    }

    if (action === "submit-teacher-closeout") {
      const ev = state.events.find((x) => x.id === target.dataset.event) || getCurrentEvent();
      const keep = state.closeout.keep.trim();
      const fix = state.closeout.fix.trim();
      if (!fix && !keep) {
        showToast("Add a close-out note first", null, "warn");
        return;
      }
      state.issues.push({
        id: "iss-" + Date.now(),
        category: ev.category,
        eventName: cleanEventTitle(ev),
        keep: keep || "整體分工順暢",
        fix: fix || "暫無待改善項目",
        author: getCurrentActorId(),
        date: "2026-12-05"
      });
      dispatchBackend({
        type: "SUBMIT_DEBRIEF_CLOSE_OUT",
        actorId: getCurrentActorId(),
        eventId: ev.id,
        keep: keep || "整體分工順暢",
        fix: fix || "暫無待改善項目"
      });
      state.closeout.keep = "";
      state.closeout.fix = "";
      render();
      showToast("Submitted close-out note");
      return;
    }

    if (action === "close-modal") {
      if (state.modal && state.modal.type === "rollcall-gate") {
        return;
      }
      state.modal = null;
      state.sheetStack = [];
      renderModal();
      return;
    }

    if (action === "export-csv") {
      closeOpenPopovers();
      exportAnnualCsv();
      return;
    }

    if (action === "copy-raw") {
      copyText(target.dataset.text || "", target.dataset.label || "text");
      return;
    }

    if (action === "undo-toast") {
      if (typeof state.lastUndo === "function") {
        const fn = state.lastUndo;
        state.lastUndo = null;
        const tEl = document.getElementById("toast");
        if (tEl) {
          tEl.classList.remove("show");
          try { if (typeof tEl.hidePopover === "function" && tEl.matches(":popover-open")) tEl.hidePopover(); } catch {}
        }
        fn();
      }
    }
  });

  // ===== CHANGE & INPUT DELEGATION =====

  document.addEventListener("change", (e) => {
    const el = e.target;

    if (el.dataset.actionChange === "set-team-filter") {
      state.teamFilter = el.value;
      render();
      return;
    }

    if (el.dataset.actionChange === "toggle-checkout-issue") {
      state.checkout.hasIssue = el.checked;
      render();
      return;
    }

    if (el.dataset.attendanceTeam !== undefined) {
      const ev = getCurrentEvent();
      const team = ev.dutyTeams[Number(el.dataset.attendanceTeam)];
      const entry = team.members.find((m) => m.id === el.dataset.attendanceMember);
      if (entry) {
        const prev = entry.status;
        entry.status = el.value;
        render();
        const mem = getMember(entry.id);
        const opt = ATTENDANCE_OPTIONS.find((o) => o.value === entry.status);
        showToast(`${mem ? mem.name : entry.id}: ${opt ? opt.label : entry.status}`, () => {
          entry.status = prev;
          render();
        });
      }
      return;
    }

    if (el.dataset.coreIdx !== undefined) {
      const ev = getCurrentEvent();
      const post = ev.corePosts[Number(el.dataset.coreIdx)];
      if (post) {
        const prev = post.status;
        post.status = el.value;
        render();
        const opt = ATTENDANCE_OPTIONS.find((o) => o.value === post.status);
        showToast(`${post.id}: ${opt ? opt.label : post.status}`, () => {
          post.status = prev;
          render();
        });
      }
      return;
    }

    if (el.dataset.checkoutField) {
      state.checkout[el.dataset.checkoutField] = el.value;
      return;
    }

    if (el.dataset.draftScriptSpeaker !== undefined && state.draft && Array.isArray(state.draft.blocks)) {
      const idx = Number(el.dataset.draftScriptSpeaker);
      if (state.draft.blocks[idx]) state.draft.blocks[idx].speakerId = el.value;
      return;
    }

    if (el.id === "intake-file-input" && state.intakeDraft) {
      const file = el.files && el.files[0];
      if (file) processIntakeFile(file);
      return;
    }

    if (el.id === "intake-mat-file-input" && state.intakeDraft) {
      if (!Array.isArray(state.intakeDraft.materials)) state.intakeDraft.materials = [];
      if (attachUploadedFilesToMaterials(el.files, state.intakeDraft.materials)) render();
      el.value = "";
      return;
    }

    if (el.id === "ed-mat-file-input" && state.eventEditor) {
      if (!Array.isArray(state.eventEditor.materials)) state.eventEditor.materials = [];
      if (attachUploadedFilesToMaterials(el.files, state.eventEditor.materials)) render();
      el.value = "";
      return;
    }

    if (el.dataset.intakeField && state.intakeDraft && V28) {
      const key = el.dataset.intakeField;
      state.intakeDraft[key] = key === "hostCode" ? V28.normalizeTeacherCode(el.value) : el.value;
      if (key === "dateIso") {
        const tier = V28.getLeadTimeTier(V28.calcSchoolDays(V28.TODAY_DEMO_ISO, el.value)).tier;
        if (tier === "basic" || tier === "urgent") {
          state.intakeDraft.prepFlags = { draftScript: false, rehearsal: false };
        }
        state.intakeDraft.ignoreDuplicate = false;
      }
      render();
      return;
    }

    if (el.dataset.intakeMatField && state.intakeDraft && Array.isArray(state.intakeDraft.materials)) {
      const idx = Number(el.dataset.intakeMatIdx);
      const item = state.intakeDraft.materials[idx];
      if (item) item[el.dataset.intakeMatField] = el.value;
      return;
    }

    if (el.id === "csv-file-input" && state.modal && state.modal.type === "csv-import") {
      const file = el.files && el.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = () => {
          if (state.modal && state.modal.type === "csv-import") {
            state.modal.data.raw = String(reader.result || "");
            renderModal();
          }
        };
        reader.readAsText(file, "UTF-8");
      }
      return;
    }

    if (el.dataset.draftNewStudent && state.editMode === "members" && state.draft) {
      if (!state.draft.newStudent) state.draft.newStudent = { id: "", name: "", team: TEAMS[0].name, rank: "member" };
      state.draft.newStudent[el.dataset.draftNewStudent] = el.value;
      if (el.dataset.draftNewStudent === "team") {
        if (el.value === "主席") state.draft.newStudent.rank = "chair";
        else if (state.draft.newStudent.rank === "chair") state.draft.newStudent.rank = "member";
        render();
      }
      return;
    }

    if (el.dataset.draftNewTeacher && state.editMode === "members" && state.draft) {
      if (!state.draft.newTeacher) state.draft.newTeacher = { code: "", name: "", position: "teacher", kind: "ca" };
      state.draft.newTeacher[el.dataset.draftNewTeacher] = el.value;
      return;
    }

    if (el.dataset.draftToplaceRank && state.editMode === "members" && state.draft) {
      const stu = (state.draft.toPlaceStudents || []).find((x) => x.id === el.dataset.draftToplaceRank);
      if (stu) stu.pendingRank = el.value;
      return;
    }

    if (el.dataset.draftToplaceTeam && state.editMode === "members" && state.draft) {
      const chosenTeam = el.value;
      if (!chosenTeam) return;
      const list = state.draft.toPlaceStudents || [];
      const idx = list.findIndex((x) => x.id === el.dataset.draftToplaceTeam);
      if (idx >= 0) {
        const [stu] = list.splice(idx, 1);
        const rankKey = chosenTeam === "主席" ? "chair" : (stu.pendingRank || "member");
        const roleMap = {
          chair: { role: "主席", adminRole: "Event Lead" },
          teamlead: { role: "正隊長", adminRole: "Co-Lead" },
          deputy: { role: "副隊長", adminRole: "Co-Lead" },
          member: { role: "組員", adminRole: "Member" }
        };
        const rm = roleMap[rankKey] || roleMap.member;
        delete stu.pendingRank;
        stu.team = chosenTeam;
        stu.role = rm.role;
        stu.adminRole = rm.adminRole;
        state.draft.members.unshift(stu);
        render();
      }
      return;
    }

    if (el.dataset.draftMemberTeam && state.editMode === "members" && state.draft) {
      const m = state.draft.members.find((x) => x.id === el.dataset.draftMemberTeam);
      if (m) {
        const wasChair = m.team === "主席";
        m.team = el.value;
        if (m.team === "主席") {
          m.role = "主席";
          m.adminRole = "Event Lead";
          render();
        } else if (wasChair) {
          m.role = "組員";
          m.adminRole = "Member";
          render();
        }
      }
      return;
    }

    if (el.dataset.draftMemberRank && state.editMode === "members" && state.draft) {
      const m = state.draft.members.find((x) => x.id === el.dataset.draftMemberRank);
      if (m) {
        if (el.value === "chair") {
          m.team = "主席";
          m.role = "主席";
          m.adminRole = "Event Lead";
        } else if (el.value === "teamlead") {
          if (m.team === "主席") m.team = TEAMS[0].name;
          m.role = "正隊長";
          m.adminRole = "Co-Lead";
        } else if (el.value === "deputy" || el.value === "colead") {
          if (m.team === "主席") m.team = TEAMS[0].name;
          m.role = "副隊長";
          m.adminRole = "Co-Lead";
        } else {
          if (m.team === "主席") m.team = TEAMS[0].name;
          m.role = "組員";
          m.adminRole = "Member";
        }
        render();
      }
      return;
    }

    if (el.dataset.zoneDraft && state.editMode === "card" && state.draft) {
      state.draft[el.dataset.zoneDraft] = el.dataset.zoneDraft === "target" ? Math.max(1, Number(el.value) || 1) : el.value;
      return;
    }

    if (el.dataset.edMatField && state.eventEditor && Array.isArray(state.eventEditor.materials)) {
      const idx = Number(el.dataset.edMatIdx);
      const item = state.eventEditor.materials[idx];
      if (item) {
        item[el.dataset.edMatField] = el.value;
      }
      return;
    }

    if (el.dataset.edShiftField && state.eventEditor && Array.isArray(state.eventEditor.shifts)) {
      const idx = Number(el.dataset.edShiftIdx);
      const item = state.eventEditor.shifts[idx];
      if (item) {
        item[el.dataset.edShiftField] = el.dataset.edShiftField === "target" ? Math.max(1, Number(el.value) || 1) : el.value;
        if (el.dataset.edShiftField === "jobType") render();
      }
      return;
    }

    if (el.dataset.edField && state.eventEditor) {
      state.eventEditor[el.dataset.edField] = el.value;
      return;
    }

    if (el.dataset.modalField && state.modal && state.modal.data) {
      const key = el.dataset.modalField;
      state.modal.data[key] = key === "roundIdx" ? Number(el.value) : el.value;
    }
  });

  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el && el.tagName === "TEXTAREA") {
      autoSizeTextarea(el);
    }
    if (el.dataset.intakeDropInput && state.intakeDraft && V28) {
      state.intakeDraft.rawNotice = el.value;
      clearTimeout(intakeParseTimer);
      intakeParseTimer = setTimeout(() => {
        if (!state.intakeDraft) return;
        const res = V28.applyParsedToDraft(state.intakeDraft, state.intakeDraft.rawNotice, TMCSS_VENUES);
        if (res.filledCount > 0) {
          state.intakePulseFields = res.filledKeys || [];
          setTimeout(() => { state.intakePulseFields = []; }, 1300);
          render();
        }
      }, 250);
      return;
    }

    if (el.dataset.intakeField && state.intakeDraft && V28) {
      const key = el.dataset.intakeField;
      state.intakeDraft[key] = key === "hostCode" ? V28.normalizeTeacherCode(el.value) : el.value;
      if (key === "hostCode") el.value = state.intakeDraft.hostCode;
      if (key === "hostCode" || key === "hostName" || key === "title" || key === "dateIso") {
        render();
      }
      return;
    }

    if (el.dataset.intakeMatField && state.intakeDraft && Array.isArray(state.intakeDraft.materials)) {
      const idx = Number(el.dataset.intakeMatIdx);
      const item = state.intakeDraft.materials[idx];
      if (item) item[el.dataset.intakeMatField] = el.value;
      return;
    }

    if (el.id === "home-search-mobile" || el.id === "home-search-desktop") {
      state.homeSearch = el.value;
      render();
      return;
    }
    if (el.id === "member-search-input") {
      state.memberSearch = el.value;
      render();
      return;
    }
    if (el.id === "help-search-input") {
      state.helpSearch = el.value;
      render();
      return;
    }
    if (el.dataset.draftNewStudent && state.editMode === "members" && state.draft) {
      if (!state.draft.newStudent) state.draft.newStudent = { id: "", name: "", team: TEAMS[0].name, rank: "member" };
      state.draft.newStudent[el.dataset.draftNewStudent] = el.value;
      return;
    }
    if (el.dataset.draftNewTeacher && state.editMode === "members" && state.draft) {
      if (!state.draft.newTeacher) state.draft.newTeacher = { code: "", name: "", position: "teacher", kind: "ca" };
      state.draft.newTeacher[el.dataset.draftNewTeacher] = el.value;
      return;
    }
    if (el.dataset.draftMembersField && state.editMode === "members" && state.draft) {
      state.draft[el.dataset.draftMembersField] = el.value;
      return;
    }
    if (el.dataset.zoneDraft && state.editMode === "card" && state.draft) {
      state.draft[el.dataset.zoneDraft] = el.dataset.zoneDraft === "target" ? Math.max(1, Number(el.value) || 1) : el.value;
      return;
    }
    if (el.dataset.zoneRuleIdx !== undefined && state.editMode === "card" && state.draft && Array.isArray(state.draft.authority)) {
      const rIdx = Number(el.dataset.zoneRuleIdx);
      if (rIdx >= 0 && rIdx < state.draft.authority.length) state.draft.authority[rIdx] = el.value;
      return;
    }
    if (el.dataset.modalSearch && state.modal && state.modal.data) {
      state.modal.data[el.dataset.modalSearch] = el.value;
      if (state.modal.type === "zone-people-picker" || state.modal.type === "add-roster-member") {
        updateUnifiedPickerListInPlace();
      } else {
        renderModal();
      }
      return;
    }
    if (el.dataset.checkoutField) {
      state.checkout[el.dataset.checkoutField] = el.value;
      return;
    }
    if (el.dataset.closeoutField) {
      state.closeout[el.dataset.closeoutField] = el.value;
      return;
    }
    if (el.dataset.edMatField && state.eventEditor && Array.isArray(state.eventEditor.materials)) {
      const idx = Number(el.dataset.edMatIdx);
      const item = state.eventEditor.materials[idx];
      if (item) item[el.dataset.edMatField] = el.value;
      return;
    }
    if (el.dataset.edShiftField && state.eventEditor && Array.isArray(state.eventEditor.shifts)) {
      const idx = Number(el.dataset.edShiftIdx);
      const item = state.eventEditor.shifts[idx];
      if (item) {
        item[el.dataset.edShiftField] = el.dataset.edShiftField === "target" ? Number(el.value) || 1 : el.value;
      }
      return;
    }
    if (el.dataset.edField && state.eventEditor) {
      state.eventEditor[el.dataset.edField] = el.value;
      return;
    }
    if (el.dataset.draftBriefFlat && state.draft) {
      state.draft[el.dataset.draftBriefFlat] = el.value;
      return;
    }
    if (el.dataset.draftDutyRole && state.draft) {
      const [tIdx, mIdx] = el.dataset.draftDutyRole.split(":").map(Number);
      state.draft.dutyTeams[tIdx].members[mIdx].role = el.value;
      return;
    }
    if (el.dataset.draftScriptBlock !== undefined && state.draft) {
      const idx = Number(el.dataset.draftScriptBlock);
      if (state.draft.blocks[idx]) state.draft.blocks[idx].text = el.value;
      return;
    }
    if (el.dataset.draftNotice && state.draft) {
      state.draft.noticeFields[el.dataset.draftNotice] = el.value;
      return;
    }
    if (el.dataset.modalField && state.modal && state.modal.data) {
      state.modal.data[el.dataset.modalField] = el.value;
    }
  });

  const mq = window.matchMedia("(min-width: 841px)");
  mq.addEventListener("change", () => render());

  window.addEventListener("resize", () => {
    ["account-menu", "page-menu", "people-filter-popover", "create-menu", "dup-template-popover"].forEach((id) => {
      const pop = document.getElementById(id);
      if (pop && pop.matches(":popover-open")) {
        const trigger = state.lastPopoverTriggers[id] || document.querySelector(`[popovertarget="${id}"]`);
        if (trigger) positionPopoverToTrigger(pop, trigger);
      }
    });
    syncOpenSmartFilterPopover(true);
  }, { passive: true });

  const appDialog = document.getElementById("app-dialog");
  if (appDialog) {
    appDialog.addEventListener("cancel", (e) => {
      if (state.modal && state.modal.type === "rollcall-gate") {
        e.preventDefault();
      }
    });
    appDialog.addEventListener("close", () => {
      if (appDialog.open) return;
      if (state.modal && state.modal.type === "rollcall-gate") {
        renderModal();
        return;
      }
      hideDialogNestedPopovers();
      if (state.smartFilterCtx && state.smartFilterCtx.scope === "modal") {
        state.smartFilterCtx = null;
      }
      if (state.higSelectTarget && state.higSelectTarget.isModalTarget) {
        state.higSelectTarget = null;
      }
      if (state.modal) {
        state.modal = null;
        state.sheetStack = [];
        getDialogStage(appDialog).innerHTML = "";
      }
      appDialog.returnValue = "";
    });
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e, dlg) => {
        if (e.target && typeof e.target.closest === "function" && e.target.closest(".float-popover")) {
          return false;
        }
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      appDialog.addEventListener("pointerdown", (e) => { pressedOutside = outside(e, appDialog); });
      appDialog.addEventListener("pointerup", (e) => {
        if (state.modal && state.modal.type === "rollcall-gate") return;
        if (pressedOutside && outside(e, appDialog)) appDialog.close();
      });
    }
  }

  function attachBackend(bridge) {
    if (!bridge || state.backendReady) return;
    state.backendReady = true;
    bridge.subscribe(() => {
      render();
    });
    render();
  }

  if (typeof window !== "undefined") {
    if (window.CABackend) {
      attachBackend(window.CABackend);
    } else {
      window.addEventListener("ca-backend-ready", (ev) => {
        attachBackend(ev.detail || window.CABackend);
      }, { once: true });
      if (window.CABackendReady && typeof window.CABackendReady.then === "function") {
        window.CABackendReady.then((bridge) => attachBackend(bridge)).catch(() => {});
      }
    }
  }

  let pushBannerTimer = null;
  function hideSimulatedPushBanner() {
    clearTimeout(pushBannerTimer);
    state.pushBanner = null;
    const el = document.getElementById("push-banner");
    if (el && el.matches(":popover-open")) {
      try { el.hidePopover(); } catch {}
    }
  }

  function showSimulatedPushBanner(payload) {
    const el = document.getElementById("push-banner");
    if (!el) return;
    clearTimeout(pushBannerTimer);
    clearTimeout(state.toastTimer);
    const toastEl = document.getElementById("toast");
    if (toastEl) {
      toastEl.classList.remove("show");
      try {
        if (typeof toastEl.hidePopover === "function" && toastEl.matches(":popover-open")) toastEl.hidePopover();
      } catch {}
    }
    state.pushBanner = payload;
    el.innerHTML = `
      <button type="button" class="push-banner-btn" data-action="open-push-deeplink">
        <span class="push-banner-app" aria-hidden="true">CA</span>
        <span class="push-banner-copy">
          <span class="push-banner-head">
            <span class="push-banner-title">${esc(payload.title || "CA Event Centre")}</span>
            <span class="push-banner-time">${esc(t("notifBannerNow"))}</span>
          </span>
          <span class="push-banner-body">${esc(payload.body || "")}</span>
        </span>
      </button>
    `;
    try { el.showPopover(); } catch {}
    pushBannerTimer = setTimeout(() => hideSimulatedPushBanner(), 7500);
  }

  function applyPushDeepLinkFromUrl(urlStr) {
    try {
      const u = new URL(urlStr || window.location.href, window.location.origin);
      const evId = u.searchParams.get("event");
      const scr = u.searchParams.get("screen");
      const zId = u.searchParams.get("zone");
      if (evId && state.events.some((ev) => ev.id === evId)) {
        state.selectedEventId = evId;
        if (zId) state.selectedCardZoneId = zId;
        if (scr) state.screen = scr;
        return true;
      }
    } catch {}
    return false;
  }

  if (typeof window !== "undefined") {
    try {
      if (window.localStorage.getItem("ca-push-enabled") === "1") state.pushEnabled = true;
    } catch {}
    applyPushDeepLinkFromUrl(window.location.href);
    if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", (ev) => {
        if (ev.data && ev.data.type === "CA_PUSH_NAVIGATE" && applyPushDeepLinkFromUrl(ev.data.url)) {
          render({ resetScroll: true });
        }
      });
    }
  }

  if (I18N) {
    I18N.onLocaleChange(() => render());
  }

  render();
})();

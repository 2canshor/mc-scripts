window.CA_V28 = (() => {
  const DATA = window.CA_DATA || {};
  const TODAY_DEMO_ISO = "2026-12-06";
  const TEACHER_CODE_RE = /^[A-Z]{2,5}[0-9]?$/;

  const esc = (s) => String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  function parseIsoDateUtc(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function formatIsoFromUtc(ms) {
    const d = new Date(ms);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function calcSchoolDays(fromIso, toIso, holidays = DATA.SCHOOL_HOLIDAYS_2627 || []) {
    const startMs = parseIsoDateUtc(fromIso || TODAY_DEMO_ISO);
    const endMs = parseIsoDateUtc(toIso);
    if (startMs === null || endMs === null) return null;
    if (endMs < startMs) return -1;
    if (endMs === startMs) return 0;
    const holidaySet = new Set(holidays);
    let count = 0;
    for (let cur = startMs + 86400000; cur <= endMs; cur += 86400000) {
      const dow = new Date(cur).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      if (holidaySet.has(formatIsoFromUtc(cur))) continue;
      count += 1;
    }
    return count;
  }

  function getLeadTimeTier(days) {
    if (days === null || days === undefined) return { tier: "none", days: null };
    if (days < 0) return { tier: "past", days };
    if (days < 3) return { tier: "urgent", days };
    if (days <= 6) return { tier: "basic", days };
    return { tier: "standard", days };
  }

  function normalizeTeacherCode(raw) {
    return String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  }

  function isValidTeacherCode(code) {
    return TEACHER_CODE_RE.test(normalizeTeacherCode(code));
  }

  const CA_FORMAL_NAMES = {
    LFL: { zh: "劉寶盈老師", en: "Ms. Lau" },
    LCY: { zh: "賴志遠副校長", en: "Vice Principal Lai" },
    THY: { zh: "唐可欣老師", en: "Ms. Tong" }
  };

  const VENUE_PAIRS = [
    ["下禮堂", "Lower Hall"],
    ["有蓋操場", "Covered Playground"],
    ["校門及地下大堂", "Main Gate & Ground Lobby"],
    ["學校大堂", "School Lobby"],
    ["主禮堂", "Main Hall"],
    ["禮堂", "School Hall"],
    ["操場", "Playground"],
    ["106 室", "Room 106"],
    ["演講廳", "Lecture Theatre"]
  ];

  function getActiveLang(lang) {
    if (lang === "en" || lang === "zh-HK") return lang;
    return (typeof window !== "undefined" && window.CA_I18N) ? window.CA_I18N.resolveLocale() : "zh-HK";
  }

  function canonicalVenue(raw) {
    const clean = String(raw || "").trim();
    if (!clean) return "";
    const hit = VENUE_PAIRS.find(([zh, en]) => clean === zh || clean.toLowerCase() === en.toLowerCase());
    return hit ? hit[0] : clean;
  }

  function formatVenue(venue, lang) {
    const clean = String(venue || "").trim();
    if (!clean) return "";
    const loc = getActiveLang(lang);
    const hit = VENUE_PAIRS.find(([zh, en]) => clean === zh || clean.toLowerCase() === en.toLowerCase());
    if (!hit) return clean;
    return loc === "en" ? hit[1] : hit[0];
  }

  function formatTeacherName(teacherOrCode, lang, teachersList = [], fallbackName = "", fallbackEn = "") {
    const loc = getActiveLang(lang);
    const code = typeof teacherOrCode === "string"
      ? normalizeTeacherCode(teacherOrCode)
      : normalizeTeacherCode(teacherOrCode && teacherOrCode.code);
    if (code && CA_FORMAL_NAMES[code]) {
      return loc === "en" ? CA_FORMAL_NAMES[code].en : CA_FORMAL_NAMES[code].zh;
    }
    const tch = (typeof teacherOrCode === "object" && teacherOrCode)
      ? teacherOrCode
      : ((teachersList || []).find((tc) => tc.code === code) || (DATA.TEACHERS || []).find((tc) => tc.code === code) || null);
    if (loc === "en") {
      return (tch && tch.englishName) || fallbackEn || (tch && tch.name) || fallbackName || code;
    }
    return (tch && tch.name) || fallbackName || fallbackEn || code;
  }

  function formatRequestTitle(req, lang) {
    if (!req) return "";
    return getActiveLang(lang) === "en" && req.titleEn ? req.titleEn : (req.title || "");
  }

  function formatRequestNotes(req, lang) {
    if (!req) return "";
    return getActiveLang(lang) === "en" && req.notesEn ? req.notesEn : (req.notes || "");
  }

  function formatRequestAttachment(req, lang) {
    if (!req) return "";
    return getActiveLang(lang) === "en" && req.attachmentNameEn ? req.attachmentNameEn : (req.attachmentName || "");
  }

  function formatLessonDisplay(lessonMatch, lang) {
    if (!lessonMatch) return { sourceName: "", fix: "" };
    const isEn = getActiveLang(lang) === "en";
    const iss = lessonMatch.issue || {};
    const src = lessonMatch.sourceEvent || {};
    return {
      sourceName: (isEn && (iss.sourceEventNameEn || src.nameEn)) ? (iss.sourceEventNameEn || src.nameEn) : (src.name || iss.sourceEventName || ""),
      fix: (isEn && iss.fixEn) ? iss.fixEn : (iss.fix || "")
    };
  }

  function formatTeacherDisplayName(rawName, title = "老師") {
    const clean = String(rawName || "").trim();
    if (!clean) return "";
    if (/(老師|副校長|校長)$/.test(clean)) return clean;
    if (/^[A-Za-z.\s'-]+$/.test(clean)) return clean;
    return `${clean}${title || "老師"}`;
  }

  function parseNoticeText(rawText, venues = DATA.TMCSS_VENUES || []) {
    const text = String(rawText || "").replace(/\r\n/g, "\n").trim();
    if (!text) return { fields: {}, filledKeys: [], filledCount: 0 };
    const fields = {};
    const filledKeys = [];

    // 1. Date extraction
    let dateIso = "";
    let m = text.match(/\b(202[5-9])[-\/.](\d{1,2})[-\/.](\d{1,2})\b/);
    if (m) {
      dateIso = `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
    } else if ((m = text.match(/\b(\d{1,2})\/(\d{1,2})\/(202[5-9])\b/))) {
      dateIso = `${m[3]}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
    } else if ((m = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/))) {
      const mon = Number(m[1]);
      const yr = mon >= 9 ? 2026 : 2027;
      dateIso = `${yr}-${String(mon).padStart(2, "0")}-${String(m[2]).padStart(2, "0")}`;
    } else if ((m = text.match(/\b(\d{1,2})\/(\d{1,2})\b/))) {
      const mon = Number(m[2]);
      const yr = mon >= 9 ? 2026 : 2027;
      dateIso = `${yr}-${String(mon).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
    }
    if (dateIso) { fields.dateIso = dateIso; filledKeys.push("dateIso"); }

    // 2. Time window extraction
    const tmRange = text.match(/(\d{1,2}:\d{2})\s*(?:–|-|~|至|to)\s*(\d{1,2}:\d{2})/i);
    if (tmRange) {
      fields.startTime = tmRange[1].padStart(5, "0");
      fields.endTime = tmRange[2].padStart(5, "0");
      filledKeys.push("time");
    } else {
      const singleTm = text.match(/(上午|下午|AM|PM)?\s*(\d{1,2}:\d{2})\s*(AM|PM)?/i);
      if (singleTm) {
        let [hh, mm] = singleTm[2].split(":").map(Number);
        const meridiem = `${singleTm[1] || ""}${singleTm[3] || ""}`.toUpperCase();
        if ((meridiem.includes("下午") || meridiem.includes("PM")) && hh < 12) hh += 12;
        fields.startTime = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
        fields.endTime = `${String(Math.min(23, hh + 1)).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
        filledKeys.push("time");
      }
    }

    // 3. Venue matching (longest first + English aliases)
    const sortedVenues = [...venues].sort((a, b) => b.length - a.length);
    const enAliases = [
      ["Lower Hall", "下禮堂"], ["Covered Playground", "有蓋操場"],
      ["School Hall", "禮堂"], ["Main Hall", "主禮堂"],
      ["Room 106", "106 室"], ["Lecture Theatre", "演講廳"], ["Playground", "操場"]
    ];
    let foundVenue = sortedVenues.find((v) => text.includes(v)) || "";
    if (!foundVenue) {
      const hit = enAliases.find(([en]) => new RegExp(`\\b${en}\\b`, "i").test(text));
      if (hit) foundVenue = hit[1];
    }
    if (foundVenue) { fields.venue = foundVenue; filledKeys.push("venue"); }

    // 4. Title from first clean heading/subject line
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    const rawTitle = (lines[0] || "")
      .replace(/^(?:校內通告|通告|主題|活動|事件|Subject|Title|RE|FW)\s*[:：]\s*/gi, "")
      .replace(/\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\s*$/, "")
      .trim();
    if (rawTitle && rawTitle.length <= 60) {
      fields.title = rawTitle;
      filledKeys.push("title");
    }

    // 5. Track, category, streams, docs, notes
    const isSpecial = /家長|資訊日|典禮|比賽|嘉年華|開放日|Parents|Ceremony|Info Day|Carnival/i.test(text);
    fields.track = isSpecial ? "Special" : "Standard";
    if (/早會|頒獎|Assembly/i.test(text)) { fields.categoryTag = "assembly"; fields.category = "早會頒獎"; }
    else if (/家長|PTA|Parents/i.test(text)) { fields.categoryTag = "parents"; fields.category = "家長活動"; }
    else if (/比賽|挑戰賽|Competition/i.test(text)) { fields.categoryTag = "competition"; fields.category = "校外比賽接待"; }
    else if (/嘉年華|資訊日|開放日|Carnival/i.test(text)) { fields.categoryTag = "carnival"; fields.category = "大型校內開放日"; }
    else if (/典禮|講座|分享|Ceremony|Talk/i.test(text)) { fields.categoryTag = "ceremony"; fields.category = "校內典禮"; }

    const streams = [];
    if (/司儀|頒獎|講稿|典禮|主持|MC|script|award/i.test(text)) streams.push("mc");
    if (/後台|頒獎|獎項|證書|台|音響|backstage|stage/i.test(text)) streams.push("bs");
    if (/嘉賓|家長|小學生|參觀|接待|帶位|guest|parent|reception/i.test(text)) streams.push("rc");
    if (streams.length) { fields.requestedStreams = streams; filledKeys.push("streams"); }

    fields.docFlags = {
      script: /講稿|司儀|script/i.test(text),
      awardees: /得獎|頒獎|獎項|award/i.test(text),
      guests: /嘉賓|家長|guest|parent/i.test(text)
    };
    const notesMatch = text.match(/(?:內容|備註|詳情|Notes?)\s*[:：]\s*(.+)/i);
    if (notesMatch) { fields.notes = notesMatch[1].trim(); filledKeys.push("notes"); }
    return { fields, filledKeys, filledCount: filledKeys.length };
  }

  async function extractDocxText(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const decoder = new TextDecoder("utf-8", { fatal: false });
    let offset = 0;
    while (offset + 30 < bytes.length) {
      if (view.getUint32(offset, true) !== 0x04034b50) break;
      const compression = view.getUint16(offset + 8, true);
      const compSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
      const dataStart = offset + 30 + nameLen + extraLen;
      const dataEnd = dataStart + compSize;
      if (name === "word/document.xml" && compSize > 0 && dataEnd <= bytes.length) {
        let xml = "";
        if (compression === 0) {
          xml = decoder.decode(bytes.subarray(dataStart, dataEnd));
        } else if (compression === 8 && typeof DecompressionStream !== "undefined") {
          const ds = new DecompressionStream("deflate-raw");
          const stream = new Blob([bytes.subarray(dataStart, dataEnd)]).stream().pipeThrough(ds);
          xml = await new Response(stream).text();
        }
        return xml
          .replace(/<\/w:p>/g, "\n")
          .replace(/<[^>]+>/g, "")
          .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          .trim();
      }
      if (compSize === 0) break;
      offset = dataEnd;
    }
    return "";
  }

  async function extractFileText(file) {
    if (!file) return { text: "", isScan: false };
    const name = String(file.name || "").toLowerCase();
    try {
      if (name.endsWith(".txt") || name.endsWith(".md") || file.type.startsWith("text/")) {
        const text = (await file.text()).trim();
        return { text, isScan: text.length < 4 };
      }
      if (name.endsWith(".docx")) {
        const text = await extractDocxText(await file.arrayBuffer());
        return { text, isScan: text.length < 6 };
      }
      if (name.endsWith(".pdf")) {
        const buf = await file.arrayBuffer();
        const raw = new TextDecoder("latin1").decode(buf);
        const chunks = [];
        const re = /\(([^()\\]{3,160})\)\s*Tj/g;
        let match;
        while ((match = re.exec(raw)) !== null) {
          const cleaned = match[1].replace(/[^\x20-\x7E\u4e00-\u9fff]/g, " ").trim();
          if (cleaned.length >= 2) chunks.push(cleaned);
        }
        const text = chunks.join("\n").trim();
        return { text, isScan: text.length < 8 };
      }
    } catch {}
    return { text: "", isScan: true };
  }

  function toMinutes(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  function parseWindowMinutes(startStr, endStr) {
    const s = toMinutes(startStr);
    if (s === null) return null;
    const e = toMinutes(endStr);
    return { start: s, end: e !== null && e > s ? e : s + 90 };
  }

  function extractEventWindow(ev) {
    const raw = `${ev.timeRange || ""} ${ev.assembly || ""}`;
    const m = raw.match(/(\d{1,2}:\d{2})\s*(?:–|-)\s*(\d{1,2}:\d{2})/);
    if (m) return { start: toMinutes(m[1]), end: toMinutes(m[2]), label: `${m[1]}–${m[2]}` };
    const s = raw.match(/(\d{1,2}:\d{2})/);
    if (s) {
      const start = toMinutes(s[1]);
      return { start, end: start + 90, label: s[1] };
    }
    return { start: 465, end: 540, label: ev.assembly || "07:45" };
  }

  function detectClashes(dateIso, startTime, endTime, events = [], pendingRequests = [], excludeReqId = "") {
    if (!dateIso) return [];
    const targetWin = parseWindowMinutes(startTime, endTime);
    const clashes = [];
    events.forEach((ev) => {
      if (ev.dateIso !== dateIso) return;
      const win = extractEventWindow(ev);
      const overlaps = !targetWin || (targetWin.start < win.end && win.start < targetWin.end);
      if (overlaps) {
        clashes.push({ kind: "overlap", title: ev.name, time: win.label, eventId: ev.id });
      } else if (ev.track === "Special") {
        clashes.push({ kind: "special", title: ev.name, time: win.label, eventId: ev.id });
      }
    });
    pendingRequests.forEach((req) => {
      if (req.status !== "PENDING" || req.id === excludeReqId || req.dateIso !== dateIso) return;
      const win = parseWindowMinutes(req.startTime, req.endTime);
      const label = [req.startTime, req.endTime].filter(Boolean).join("–");
      const overlaps = !targetWin || !win || (targetWin.start < win.end && win.start < targetWin.end);
      if (overlaps) {
        clashes.push({ kind: "overlap", title: req.title, time: label, pendingId: req.id });
      }
    });
    return clashes;
  }

  function detectDuplicateRequest(hostCode, dateIso, title, events = [], pendingRequests = [], excludeReqId = "") {
    if (!dateIso) return null;
    const normCode = normalizeTeacherCode(hostCode);
    const normTitle = String(title || "").trim().toLowerCase();
    for (const req of pendingRequests) {
      if (req.status !== "PENDING" || req.id === excludeReqId || req.dateIso !== dateIso) continue;
      const sameHost = normCode && normalizeTeacherCode(req.hostCode) === normCode;
      const sameTitle = normTitle.length >= 3 && String(req.title || "").trim().toLowerCase() === normTitle;
      if (sameHost || sameTitle) {
        return { kind: "pending", id: req.id, title: req.title, dateIso: req.dateIso };
      }
    }
    for (const ev of events) {
      if (ev.dateIso !== dateIso) continue;
      const sameHost = normCode && Array.isArray(ev.teacherCodes) && ev.teacherCodes.includes(normCode);
      const sameTitle = normTitle.length >= 3 && String(ev.name || "").trim().toLowerCase().includes(normTitle);
      if (sameHost || sameTitle) {
        return { kind: "event", id: ev.id, title: ev.name, dateIso: ev.dateIso };
      }
    }
    return null;
  }

  function subtractMinutes(hhmm, delta = 15) {
    const mins = toMinutes(hhmm);
    if (mins === null) return String(hhmm || "07:30");
    const out = Math.max(0, mins - delta);
    return `${String(Math.floor(out / 60)).padStart(2, "0")}:${String(out % 60).padStart(2, "0")}`;
  }

  function formatShortDdMm(dateIso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateIso || ""));
    return m ? `${m[3]}/${m[2]}` : String(dateIso || "");
  }

  function formatCanonicalTeamsName(title, dateIso) {
    const clean = String(title || "")
      .replace(/^[【\[]|[】\]]$/g, "")
      .replace(/\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\s*$/, "")
      .trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateIso || ""));
    const stamp = m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : "";
    return stamp ? `【${clean} ${stamp}】` : `【${clean}】`;
  }

  function buildArrivalNotice(ev, t, cleanTitle, originUrl) {
    const startMatch = `${ev.timeRange || ""} ${ev.assembly || ""}`.match(/(\d{1,2}:\d{2})/);
    const arrivalTime = startMatch ? subtractMinutes(startMatch[1], 15) : (ev.assembly || "07:30");
    const contact = (ev.brief && ev.brief.contact) ? ev.brief.contact : (ev.lead || "5A12 陳加森");
    const base = originUrl || "https://ca.tmcss.edu.hk";
    return t("arrivalNoticeTemplate", {
      title: cleanTitle,
      date: ev.dateShort || formatShortDdMm(ev.dateIso),
      arrivalTime,
      venue: ev.venue || "下禮堂",
      contact,
      url: `${base}/?event=${encodeURIComponent(ev.id)}`
    });
  }

  function buildTeamsSetupPack(ev, hostCode, newPassword, t, originUrl) {
    const groupName = formatCanonicalTeamsName(ev.name, ev.dateIso);
    const startMatch = `${ev.timeRange || ""} ${ev.assembly || ""}`.match(/(\d{1,2}:\d{2})/);
    const arrivalTime = startMatch ? subtractMinutes(startMatch[1], 15) : (ev.assembly || "07:30");
    const teams = (ev.dutyTeams || []).map((tm) => tm.teamName).join("、") || "Special Shifts";
    const base = originUrl || "https://ca.tmcss.edu.hk";
    const credLine = newPassword ? `\nInitial Password: ${newPassword}` : "";
    const text = t("teamsSetupPackTemplate", {
      groupName,
      date: ev.dateShort || formatShortDdMm(ev.dateIso),
      time: ev.timeRange || ev.assembly || "07:45",
      arrivalTime,
      venue: ev.venue || "下禮堂",
      lead: ev.lead || "5A12 陳加森",
      teams,
      url: `${base}/?event=${encodeURIComponent(ev.id)}`,
      hostCode: hostCode || "SMK",
      credLine
    });
    return { groupName, text };
  }

  function findMatchingPastLesson(categoryTag, category, issues = [], events = []) {
    const evById = new Map(events.map((e) => [e.id, e]));
    const catByTag = {
      assembly: "早會頒獎",
      competition: "校外比賽接待",
      carnival: "大型校內開放日",
      parents: "家長活動",
      ceremony: "校內典禮"
    };
    const wantCat = category || catByTag[categoryTag] || "";
    for (const iss of issues) {
      if (!iss.fix || !iss.fix.trim()) continue;
      const src = iss.eventId ? evById.get(iss.eventId) : null;
      const issCat = iss.category || iss.eventCategory || (src && src.category) || "";
      const issTag = (src && src.categoryTag) || "";
      if ((wantCat && issCat === wantCat) || (categoryTag && issTag === categoryTag)) {
        return {
          issue: iss,
          sourceEvent: src || {
            name: iss.sourceEventName || iss.eventName || issCat,
            dateIso: iss.date || "",
            sourceDate: iss.sourceDate || ""
          }
        };
      }
    }
    return null;
  }

  function getRecurringTemplates(events = []) {
    const seen = new Set();
    const out = [];
    const sorted = [...events].sort((a, b) => String(b.dateIso || "").localeCompare(String(a.dateIso || "")));
    for (const ev of sorted) {
      const key = ev.categoryTag || ev.category || ev.id;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(ev);
      if (out.length >= 3) break;
    }
    return out;
  }

  function createIntakeDraft(opts = {}) {
    const isTeacher = Boolean(opts.isTeacher);
    const isHost = Boolean(opts.isHost);
    const defaultHostCode = isTeacher ? (opts.actorCode || "LFL") : (isHost ? (opts.actorCode || "SMK") : "");
    return {
      step: 1, // 1 | 2 | 3
      mode: "my",
      routeDest: "queue",
      rawNotice: "",
      parseState: "", // "" | "parsed" | "scan"
      parsedCount: 0,
      attachmentName: "",
      activePresetId: "",
      hostCode: defaultHostCode,
      hostName: "",
      hostTitle: "老師",
      title: "",
      category: "早會頒獎",
      categoryTag: "assembly",
      track: "Standard",
      dateIso: "",
      startTime: "07:45",
      endTime: "08:30",
      venue: "",
      urgentReason: "",
      requestedStreams: ["mc", "bs"],
      docFlags: { script: true, awardees: false, guests: false },
      prepFlags: { draftScript: false, rehearsal: false },
      notes: "",
      materials: [],
      ignoreDuplicate: false
    };
  }

  function formatFileSize(bytes) {
    const n = Number(bytes) || 0;
    if (!n) return "";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function findKnownTeacherByCode(normCode, state) {
    if (!normCode || normCode.length < 2) return null;
    const direct = (state.teachers || []).find((tc) => normalizeTeacherCode(tc.code) === normCode);
    if (direct) return direct;
    const fromPending = (state.pendingRequests || []).find((r) => normalizeTeacherCode(r.hostCode) === normCode && String(r.hostName || "").trim());
    if (fromPending) {
      return {
        code: normCode,
        name: fromPending.hostName,
        englishName: fromPending.hostNameEn || fromPending.hostName,
        isFromPending: true
      };
    }
    return null;
  }

  function getIntakeStepMeta(draft, state) {
    const normCode = normalizeTeacherCode(draft.hostCode);
    const knownTeacher = findKnownTeacherByCode(normCode, state);
    const showNewTeacher = !knownTeacher && isValidTeacherCode(normCode);
    const codeOk = isValidTeacherCode(normCode) && (Boolean(knownTeacher) || String(draft.hostName || "").trim().length >= 1);
    const days = draft.dateIso ? calcSchoolDays(TODAY_DEMO_ISO, draft.dateIso) : null;
    const tierInfo = getLeadTimeTier(days);
    const step1Valid = codeOk;
    const step2Valid = Boolean(String(draft.title || "").trim() && draft.dateIso && tierInfo.tier !== "past");
    const streamsOk = Array.isArray(draft.requestedStreams) && draft.requestedStreams.length > 0;
    const canSubmit = step1Valid && step2Valid && streamsOk;
    const step = Math.min(3, Math.max(1, Number(draft.step) || 1));
    return { normCode, knownTeacher, showNewTeacher, codeOk, days, tierInfo, step1Valid, step2Valid, streamsOk, canSubmit, step };
  }

  function renderIntakeReceipt(receipt, ctx) {
    const { state, t, ICONS, isStandalone } = ctx;
    const loc = getActiveLang();
    const streamNames = (receipt.requestedStreams || []).map((s) => (
      s === "mc" ? t("streamMc") : (s === "bs" ? t("streamBs") : t("streamRc"))
    )).join(" · ");
    const hostDisplay = formatTeacherName(receipt.hostCode, loc, state.teachers, receipt.hostName, receipt.hostNameEn);
    const venueDisplay = formatVenue(receipt.venue || "下禮堂", loc);
    const titleDisplay = formatRequestTitle(receipt, loc);
    const notesDisplay = formatRequestNotes(receipt, loc);
    const days = receipt.dateIso ? calcSchoolDays(TODAY_DEMO_ISO, receipt.dateIso) : 5;
    const tier = receipt.leadTimeTier || getLeadTimeTier(days).tier;
    const tierClass = tier === "urgent" ? "is-urgent" : (tier === "basic" ? "is-basic" : "is-standard");
    const tierSub = tier === "urgent"
      ? t("receiptTierUrgent")
      : (tier === "basic" ? t("receiptTierBasic", { n: Math.max(1, days) }) : t("receiptTierStandard", { n: Math.max(5, days) }));
    // stroke-ok: animated confirmation checkmark inside receipt medallion
    const checkSvg = `<svg class="receipt-check-svg" viewBox="0 0 36 36" width="36" height="36" fill="none" aria-hidden="true"><path class="receipt-check-path" d="M9.5 18.5L15.5 24.5L26.5 12" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return `
      <div class="intake-receipt-view">
        <div class="receipt-hero">
          <div class="receipt-medallion ${tierClass}" aria-hidden="true">${checkSvg}</div>
          <h1 class="receipt-hero-title">${esc(t("receiptHeroTitle"))}</h1>
          <div class="receipt-hero-sub ${tierClass}">${esc(tierSub)}</div>
        </div>
        <div class="hig-form-group receipt-summary-group">
          <div class="hig-form-row">
            <span class="hig-row-label">${esc(t("formTitleLabel"))}</span>
            <span class="hig-row-value">${esc(titleDisplay)}</span>
          </div>
          <div class="hig-form-row">
            <span class="hig-row-label">${esc(t("formDateLabel"))}</span>
            <span class="hig-row-value tabular">${esc(formatShortDdMm(receipt.dateIso))} · ${esc(receipt.startTime)}${receipt.endTime ? `–${esc(receipt.endTime)}` : ""}</span>
          </div>
          <div class="hig-form-row">
            <span class="hig-row-label">${esc(t("formVenueLabel"))}</span>
            <span class="hig-row-value">${esc(venueDisplay)}</span>
          </div>
          <div class="hig-form-row">
            <span class="hig-row-label">${esc(t("factHost"))}</span>
            <span class="hig-row-value">${esc(hostDisplay)}</span>
          </div>
          <div class="hig-form-row">
            <span class="hig-row-label">${esc(t("factSupport"))}</span>
            <span class="hig-row-value">${esc(streamNames)}</span>
          </div>
          ${notesDisplay ? `
            <div class="hig-form-row">
              <span class="hig-row-label">${esc(t("formNotesLabel"))}</span>
              <span class="hig-row-value">${esc(notesDisplay)}</span>
            </div>
          ` : ""}
        </div>
        <div class="bottom-dock-pair intake-receipt-actions">
          ${tier === "urgent"
            ? `<button type="button" class="capsule-btn tonal" data-action="intake-contact-ca-receipt">${ICONS.copy}<span>${esc(t("contactCaBtn"))}</span></button>`
            : `<button type="button" class="capsule-btn tonal" data-action="intake-submit-another">${esc(t("receiptSubmitAnother"))}</button>`
          }
          ${isStandalone
            ? `<button type="button" class="capsule-btn primary" data-action="intake-go-signin">${esc(t("receiptDone"))}</button>`
            : `<button type="button" class="capsule-btn primary" data-action="cancel-intake">${esc(t("receiptDone"))}</button>`
          }
        </div>
      </div>
    `;
  }

  function renderIntakeStepHeader(meta, t) {
    const titles = [t("intakeStep1Title"), t("intakeStep2Title"), t("intakeStep3Title")];
    const { step, step1Valid, step2Valid } = meta;
    return `
      <div class="step-bar">
        <span class="step-caption">${esc(t("stepOf3", { n: step }))}</span>
        <div class="step-dots" role="tablist" aria-label="${esc(t("intakeTitle"))}">
          <button type="button" class="step-dot ${step >= 1 ? "active" : ""}" data-action="intake-go-step" data-step="1" aria-label="${esc(titles[0])}"></button>
          <button type="button" class="step-dot ${step >= 2 ? "active" : ""}" data-action="intake-go-step" data-step="2" ${!step1Valid && step < 2 ? "disabled" : ""} aria-label="${esc(titles[1])}"></button>
          <button type="button" class="step-dot ${step >= 3 ? "active" : ""}" data-action="intake-go-step" data-step="3" ${(!step1Valid || !step2Valid) && step < 3 ? "disabled" : ""} aria-label="${esc(titles[2])}"></button>
        </div>
      </div>
      <div class="page-header">
        <h1 class="page-title">${esc(titles[step - 1])}</h1>
      </div>
    `;
  }

  function renderIntakeStep1(draft, meta, ctx) {
    const { state, t, ICONS, renderAvatar } = ctx;
    const loc = getActiveLang();
    const knownDisplay = meta.knownTeacher ? formatTeacherName(meta.knownTeacher, loc, state.teachers) : "";
    const roleLabel = draft.hostTitle === "副校長"
      ? t("teacherTitleVp")
      : (draft.hostTitle === "校長" ? t("teacherTitlePrincipal") : t("teacherTitleTeacher"));
    return `
      <section class="ed-section">
        <div class="hig-form-group">
          <div class="hig-form-row">
            <label class="hig-row-label" for="intake-host-code">${esc(t("teacherCodeLabel"))}</label>
            <input id="intake-host-code" class="hig-row-input is-code" type="text" value="${esc(draft.hostCode)}" data-intake-field="hostCode" autocapitalize="characters" autocomplete="off" placeholder="${esc(t("teacherCodePlaceholder"))}" aria-label="${esc(t("teacherCodeLabel"))}">
            ${meta.knownTeacher ? `
              <span class="intake-teacher-chip">
                ${renderAvatar("teacher", meta.knownTeacher.code, "sm")}
                <span>${esc(knownDisplay)}</span>
              </span>
            ` : ""}
          </div>
          ${meta.showNewTeacher ? `
            <div class="hig-form-row">
              <label class="hig-row-label" for="intake-host-name">${esc(t("formNameLabel"))}</label>
              <input id="intake-host-name" class="hig-row-input" type="text" value="${esc(draft.hostName)}" data-intake-field="hostName" placeholder="${esc(t("teacherFullNamePlaceholder"))}" aria-label="${esc(t("teacherFullName"))}">
            </div>
            <div class="hig-form-row">
              <span class="hig-row-label">${esc(t("formTitleRoleLabel"))}</span>
              <button type="button" class="hig-select-btn fill" data-action="open-hig-select" data-select-kind="intake-host-title" aria-label="${esc(t("teacherTitleLabel"))}">
                <span>${esc(roleLabel)}</span>
                ${ICONS.chevronUpDown}
              </button>
            </div>
          ` : ""}
        </div>
      </section>

      <section class="ed-section">
        <div class="hig-form-group" id="intake-drop-well">
          <div class="hig-form-row is-top intake-quickfill-row">
            <textarea id="intake-drop-input" class="intake-drop-textarea" data-intake-drop-input="1" placeholder="${esc(t("quickFillPlaceholder"))}" aria-label="${esc(t("quickFillPlaceholder"))}">${esc(draft.rawNotice)}</textarea>
            <input id="intake-file-input" type="file" accept=".pdf,.docx,.doc,.txt,.png,.jpg,.jpeg" hidden>
            <div class="intake-quickfill-toolbar">
              <button type="button" class="intake-quickfill-btn" data-action="intake-pick-file">
                ${ICONS.clip}<span>${esc(t("intakeUploadBtn"))}</span>
              </button>
              <button type="button" class="intake-quickfill-btn" data-action="intake-paste-demo">
                ${ICONS.doc}<span>${esc(t("intakePasteDemoBtn"))}</span>
              </button>
            </div>
          </div>
          ${draft.attachmentName ? `
            <div class="hig-form-row">
              <span class="intake-attach-chip">
                ${ICONS.clip}<span>${esc(draft.attachmentName)}</span>
                <button type="button" class="intake-attach-remove" data-action="intake-remove-file" aria-label="${esc(t("remove"))}">${ICONS.close}</button>
              </span>
            </div>
          ` : ""}
          ${draft.parseState === "parsed" ? `
            <div class="hig-form-row intake-parsed-row">
              <span class="intake-parsed-label">${esc(t("intakeParsedBanner", { n: draft.parsedCount }))}</span>
              <button type="button" class="intake-clear-link" data-action="intake-clear-drop">${esc(t("intakeClearBtn"))}</button>
            </div>
          ` : ""}
        </div>
      </section>
    `;
  }

  function renderIntakeStep2(draft, meta, ctx) {
    const { state, t, ICONS } = ctx;
    const loc = getActiveLang();
    const pulse = (k) => (state.intakePulseFields || []).includes(k) ? "intake-pulse" : "";
    const clashes = draft.dateIso ? detectClashes(draft.dateIso, draft.startTime, draft.endTime, state.events, state.pendingRequests) : [];
    const dup = (!draft.ignoreDuplicate && draft.dateIso)
      ? detectDuplicateRequest(meta.normCode, draft.dateIso, draft.title, state.events, state.pendingRequests)
      : null;

    return `
      <section class="ed-section">
        <div class="hig-form-group">
          <div class="hig-form-row ${pulse("title")}">
            <input id="intake-title-input" class="hig-row-title-input" type="text" value="${esc(draft.title)}" data-intake-field="title" placeholder="${esc(t("eventTitle"))}" aria-label="${esc(t("eventTitle"))}">
          </div>
          <div class="hig-form-row ${pulse("venue")}">
            <label class="hig-row-label" for="intake-venue-input">${esc(t("formVenueLabel"))}</label>
            <input id="intake-venue-input" class="hig-row-input" type="text" value="${esc(formatVenue(draft.venue, loc))}" data-intake-field="venue" placeholder="${esc(t("venue"))}" aria-label="${esc(t("venue"))}">
            <button type="button" class="icon-btn-subtle" data-action="open-hig-select" data-select-kind="intake-venue" aria-label="${esc(t("venue"))}" title="${esc(t("venue"))}">${ICONS.chevronUpDown}</button>
          </div>
          <div class="hig-form-row ${pulse("dateIso")}" data-action="open-date-cell">
            <label class="hig-row-label" for="intake-date-input">${esc(t("formDateLabel"))}</label>
            <input id="intake-date-input" class="hig-row-input is-date" type="date" value="${esc(draft.dateIso)}" data-intake-field="dateIso" aria-label="${esc(t("startDate"))}">
          </div>
          <div class="hig-form-row ${pulse("time")}">
            <span class="hig-row-label">${esc(t("formTimeLabel"))}</span>
            <div class="hig-time-pair">
              <input id="intake-start-input" class="hig-row-input is-time" type="time" value="${esc(draft.startTime)}" data-intake-field="startTime" aria-label="${esc(t("startTimeLabel"))}">
              <span class="hig-time-sep" aria-hidden="true">–</span>
              <input id="intake-end-input" class="hig-row-input is-time" type="time" value="${esc(draft.endTime)}" data-intake-field="endTime" aria-label="${esc(t("endTimeLabel"))}">
            </div>
          </div>
        </div>
        ${meta.tierInfo.tier === "past" ? `
          <div class="intake-inline-alert">${ICONS.alert}<span>${esc(t("tierPastDate"))}</span></div>
        ` : ""}
        ${clashes.map((c) => `
          <div class="intake-inline-alert">
            ${ICONS.alert}
            <span>${esc(c.kind === "special" ? t("clashSameDaySpecial", { title: c.title }) : t("clashTimeOverlap", { title: c.title, time: c.time }))}</span>
          </div>
        `).join("")}
        ${dup ? `
          <div class="hig-form-group">
            <div class="hig-form-row">
              <span class="hig-row-value">${esc(t("dupGuardTitle", { title: dup.title, date: formatShortDdMm(dup.dateIso) }))}</span>
            </div>
            <div class="hig-form-row intake-dup-row">
              <button type="button" class="intake-tonal-pill" data-action="intake-view-duplicate" data-dup-kind="${dup.kind}" data-dup-id="${esc(dup.id)}">${esc(t("dupViewExisting"))}</button>
              <button type="button" class="intake-tonal-pill" data-action="intake-ignore-duplicate">${esc(t("dupSubmitAnyway"))}</button>
            </div>
          </div>
        ` : ""}
      </section>
    `;
  }

  function renderIntakeStep3(draft, meta, ctx) {
    const { state, t, ICONS } = ctx;
    const loc = getActiveLang();
    const isBasicOrUrgent = meta.tierInfo.tier === "basic" || meta.tierInfo.tier === "urgent";
    const streams = [
      { id: "mc", icon: ICONS.mic, label: t("streamMc") },
      { id: "bs", icon: ICONS.stage, label: t("streamBs") },
      { id: "rc", icon: ICONS.hand, label: t("streamRc") }
    ];
    const hostDisplay = meta.knownTeacher
      ? formatTeacherName(meta.knownTeacher, loc, state.teachers)
      : formatTeacherDisplayName(draft.hostName, draft.hostTitle);
    const venueDisplay = formatVenue(draft.venue || "下禮堂", loc);
    const timeText = [draft.startTime, draft.endTime].filter(Boolean).join("–");
    const summaryParts = [formatShortDdMm(draft.dateIso), timeText, venueDisplay, hostDisplay || meta.normCode].filter(Boolean);

    return `
      <div class="intake-summary-strip">
        <div class="intake-summary-copy">
          <div class="intake-summary-title">${esc(draft.title || t("eventTitle"))}</div>
          <div class="intake-summary-meta">${esc(summaryParts.join(" · "))}</div>
        </div>
        <button type="button" class="intake-summary-edit" data-action="intake-go-step" data-step="2">${esc(t("intakeSummaryEdit"))}</button>
      </div>

      <section class="ed-section">
        <div class="section-eyebrow">${esc(t("supportScopeSection"))}</div>
        <div class="choice-group">
          ${streams.map((st) => {
            const active = (draft.requestedStreams || []).includes(st.id);
            return `
              <button type="button" class="choice-chip ${active ? "active" : ""}" data-action="intake-toggle-stream" data-stream="${st.id}" aria-pressed="${active}">
                ${st.icon}<span>${esc(st.label)}</span>
              </button>
            `;
          }).join("")}
        </div>
      </section>

      ${!isBasicOrUrgent ? `
        <section class="ed-section">
          <div class="section-eyebrow">${esc(t("prepSection"))}</div>
          <div class="hig-form-group">
            <div class="hig-form-row hig-toggle-row" data-action="intake-toggle-prep" data-prep="draftScript">
              <span class="hig-row-title">${esc(t("prepDraftScript"))}</span>
              <button type="button" class="hig-switch ${draft.prepFlags?.draftScript ? "on" : ""}" role="switch" aria-checked="${Boolean(draft.prepFlags?.draftScript)}" tabindex="-1"></button>
            </div>
            <div class="hig-form-row hig-toggle-row" data-action="intake-toggle-prep" data-prep="rehearsal">
              <span class="hig-row-title">${esc(t("prepRehearsal"))}</span>
              <button type="button" class="hig-switch ${draft.prepFlags?.rehearsal ? "on" : ""}" role="switch" aria-checked="${Boolean(draft.prepFlags?.rehearsal)}" tabindex="-1"></button>
            </div>
          </div>
        </section>
      ` : ""}

      <section class="ed-section">
        <div class="section-eyebrow">${esc(t("notes"))}</div>
        <div class="hig-form-group" id="intake-materials-group" data-mat-drop-target="intake">
          <div class="hig-form-row is-top">
            <textarea class="hig-row-textarea" data-intake-field="notes" placeholder="${esc(t("intakeNotesPlaceholder"))}" aria-label="${esc(t("notes"))}">${esc(draft.notes)}</textarea>
          </div>
          ${(draft.materials || []).map((mat, idx) => (mat.kind === "file" ? `
            <div class="hig-form-row hig-file-row">
              <span class="hig-file-badge" aria-hidden="true">${ICONS.doc}</span>
              <input class="hig-row-input" type="text" value="${esc(mat.title || mat.fileName || "")}" data-intake-mat-idx="${idx}" data-intake-mat-field="title" placeholder="${esc(t("materialTitle"))}">
              ${mat.fileSize ? `<span class="hig-file-meta">${esc(formatFileSize(mat.fileSize))}</span>` : ""}
              <button type="button" class="icon-btn-subtle" data-action="intake-remove-material" data-mat-idx="${idx}" aria-label="${esc(t("remove"))}">${ICONS.close}</button>
            </div>
          ` : `
            <div class="hig-form-row hig-link-row">
              <input class="hig-row-input" type="text" value="${esc(mat.title)}" data-intake-mat-idx="${idx}" data-intake-mat-field="title" placeholder="${esc(t("materialTitle"))}">
              <input class="hig-row-input is-url" type="url" value="${esc(mat.url)}" data-intake-mat-idx="${idx}" data-intake-mat-field="url" placeholder="${esc(t("materialUrl"))}">
              <button type="button" class="icon-btn-subtle" data-action="intake-remove-material" data-mat-idx="${idx}" aria-label="${esc(t("remove"))}">${ICONS.close}</button>
            </div>
          `)).join("")}
          <input id="intake-mat-file-input" type="file" multiple accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg" hidden>
          <div class="hig-form-row hig-materials-actions">
            <button type="button" class="hig-mat-action-btn" data-action="intake-pick-mat-file">
              ${ICONS.clip}<span>${esc(t("uploadFileBtn"))}</span>
            </button>
            <button type="button" class="hig-mat-action-btn" data-action="intake-add-material">
              ${ICONS.link}<span>${esc(t("addCloudLinkBtn"))}</span>
            </button>
          </div>
        </div>
      </section>
    `;
  }

  function renderIntakeFormBody(draft, ctx) {
    const meta = getIntakeStepMeta(draft, ctx.state, ctx.isTeacher);
    const stepBody = meta.step === 1
      ? renderIntakeStep1(draft, meta, ctx)
      : (meta.step === 2 ? renderIntakeStep2(draft, meta, ctx) : renderIntakeStep3(draft, meta, ctx));
    return `
      <div class="ed-form intake-step-flow" data-intake-step="${meta.step}">
        ${renderIntakeStepHeader(meta, ctx.t)}
        ${stepBody}
      </div>
    `;
  }

  function renderIntakeDock(draft, ctx) {
    const { state, t, ICONS, isTeacher } = ctx;
    const meta = getIntakeStepMeta(draft, state, isTeacher);
    if (meta.step === 1) {
      return `
        <div class="bottom-dock">
          <div class="bottom-dock-inner">
            <button type="button" class="capsule-btn primary intake-dock-solo" data-action="intake-next-step" ${meta.step1Valid ? "" : "disabled"}>
              <span>${esc(t("continue"))}</span>${ICONS.chevronRight}
            </button>
          </div>
        </div>
      `;
    }
    if (meta.step === 2) {
      return `
        <div class="bottom-dock">
          <div class="bottom-dock-inner">
            <div class="bottom-dock-pair">
              <button type="button" class="capsule-btn tonal" data-action="intake-prev-step">${esc(t("back"))}</button>
              <button type="button" class="capsule-btn primary" data-action="intake-next-step" ${meta.step2Valid ? "" : "disabled"}>
                <span>${esc(t("continue"))}</span>${ICONS.chevronRight}
              </button>
            </div>
          </div>
        </div>
      `;
    }
    return `
      <div class="bottom-dock">
        <div class="bottom-dock-inner">
          <div class="bottom-dock-pair">
            <button type="button" class="capsule-btn tonal" data-action="intake-prev-step">${esc(t("back"))}</button>
            <button type="button" class="capsule-btn primary" data-action="intake-submit" ${meta.canSubmit ? "" : "disabled"}>
              ${ICONS.send}<span>${esc(t("submitRequestBtn"))}</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderIntakeView(ctx) {
    const { state, t, ICONS, I18N, isStandalone, hasValidToken, renderPageBar, renderBackCircle } = ctx;
    const langPref = I18N ? I18N.getLangPref() : "auto";
    const langChoices = [
      { id: "auto", label: t("langAuto") },
      { id: "en", label: "EN" },
      { id: "zh-HK", label: "繁中" }
    ];

    if (isStandalone) {
      const topbar = `
        <header class="intake-topbar">
          <div class="intake-topbar-inner">
            <div class="intake-brand">
              <span class="intake-emblem" aria-hidden="true">CA</span>
              <span class="intake-brand-title">${esc(t("intakeTitle"))}</span>
            </div>
            <div class="intake-topbar-right">
              <div class="intake-lang-seg" role="radiogroup" aria-label="${esc(t("language"))}">
                ${langChoices.map((c) => `
                  <button type="button" role="radio" aria-checked="${langPref === c.id}" class="intake-lang-btn ${langPref === c.id ? "active" : ""}" data-action="set-lang-pref" data-lang="${c.id}">${esc(c.label)}</button>
                `).join("")}
              </div>
              <button type="button" class="intake-signin-btn" data-action="intake-go-signin">${esc(t("intakeSignIn"))}</button>
            </div>
          </div>
        </header>
      `;

      if (!hasValidToken) {
        return `
          <div class="intake-shell">
            ${topbar}
            <div class="intake-token-gate">
              <div class="intake-token-card">
                <span class="intake-emblem" style="inline-size:44px;block-size:44px;font-size:15px;" aria-hidden="true">CA</span>
                <h1 class="intake-token-title">${esc(t("intakeTokenGateTitle"))}</h1>
                <p class="intake-token-body">${esc(t("intakeTokenGateBody"))}</p>
                <button type="button" class="capsule-btn primary" data-action="intake-go-signin">${esc(t("intakeTokenGateBtn"))}</button>
              </div>
            </div>
          </div>
        `;
      }

      return `
        <div class="intake-shell">
          ${topbar}
          <div class="intake-scroll">
            <div class="intake-inner">
              ${state.intakeReceipt
                ? renderIntakeReceipt(state.intakeReceipt, ctx)
                : renderIntakeFormBody(state.intakeDraft, ctx)}
            </div>
          </div>
          ${state.intakeReceipt ? "" : renderIntakeDock(state.intakeDraft, ctx)}
        </div>
      `;
    }

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("cancel-intake"),
        centerTitle: t("intakeTitle")
      })}
      <div class="page-scroll">
        <div class="page-inner edit-inner">
          ${state.intakeReceipt
            ? renderIntakeReceipt(state.intakeReceipt, ctx)
            : renderIntakeFormBody(state.intakeDraft, ctx)}
        </div>
      </div>
      ${state.intakeReceipt ? "" : renderIntakeDock(state.intakeDraft, ctx)}
    `;
  }

  function renderPendingTray(ctx) {
    const { state, t, ICONS, showCount, canManageEvents, isHostTeacher, inDesktopMaster, formatDateRangeMeta } = ctx;
    const loc = getActiveLang();
    const allPending = (state.pendingRequests || [])
      .filter((r) => r.status === "PENDING")
      .slice()
      .sort((a, b) => {
        const da = String(a.dateIso || "9999-99-99");
        const db = String(b.dateIso || "9999-99-99");
        if (da !== db) return da.localeCompare(db);
        return String(a.startTime || "99:99").localeCompare(String(b.startTime || "99:99"));
      });
    const fmtDate = (iso) => (formatDateRangeMeta ? formatDateRangeMeta(iso, "").dateShort : formatShortDdMm(iso));
    if (canManageEvents) {
      if (!allPending.length) return "";
      const countSuffix = showCount(allPending.length) ? ` (${allPending.length})` : "";
      return `
        <section class="section-block pending-tray">
          <div class="pending-tray-head">
            <span class="section-eyebrow">${esc(t("pendingSection"))}${esc(countSuffix)}</span>
            <span class="pending-dot" aria-hidden="true"></span>
          </div>
          <div class="editorial-list">
            ${allPending.map((req) => {
              const active = inDesktopMaster && state.screen === "pending-review" && state.selectedPendingId === req.id;
              const urgentVisual = req.leadTimeTier === "urgent"
                ? `<span class="pending-urgent-icon" aria-label="${esc(t("tierBadgeUrgent"))}" title="${esc(t("tierBadgeUrgent"))}">${ICONS.alert}</span>`
                : "";
              return `
                <button type="button" class="nav-row ${active ? "active" : ""}" data-action="open-pending-review" data-pending-id="${esc(req.id)}">
                  <span class="nav-row-lead">
                    <span class="nav-date">${esc(fmtDate(req.dateIso))}</span>
                    <span class="nav-title">${esc(formatRequestTitle(req, loc))}</span>
                  </span>
                  <span class="nav-trailing">
                    ${urgentVisual}
                    ${ICONS.chevronRight}
                  </span>
                </button>
              `;
            }).join("")}
          </div>
        </section>
      `;
    }
    if (isHostTeacher) {
      const code = state.hostTeacherCode || "SMK";
      const mine = allPending.filter((r) => r.hostCode === code || r.submittedBy === code);
      if (!mine.length) return "";
      return `
        <section class="section-block pending-tray">
          <div class="pending-tray-head">
            <span class="section-eyebrow">${esc(t("myPendingRequests"))}</span>
            <span class="pending-dot" aria-hidden="true"></span>
          </div>
          <div class="editorial-list">
            ${mine.map((req) => {
              const active = inDesktopMaster && state.screen === "pending-review" && state.selectedPendingId === req.id;
              return `
                <button type="button" class="nav-row ${active ? "active" : ""}" data-action="open-pending-review" data-pending-id="${esc(req.id)}">
                  <span class="nav-row-lead">
                    <span class="nav-date">${esc(fmtDate(req.dateIso))}</span>
                    <span class="nav-title">${esc(formatRequestTitle(req, loc))}</span>
                  </span>
                  <span class="nav-trailing">
                    <span class="pending-dot" aria-label="${esc(t("receiptStatusPending"))}"></span>
                    ${ICONS.chevronRight}
                  </span>
                </button>
              `;
            }).join("")}
          </div>
        </section>
      `;
    }
    return "";
  }

  function formatUrgentReason(reason, t) {
    if (reason === "school_directive") return t("overrideDirective");
    if (reason === "schedule_change") return t("overrideChange");
    if (reason === "make_up") return t("overrideMakeup");
    return "";
  }

  function renderPendingReviewScreen(req, ctx) {
    const {
      state, t, ICONS, TEAMS, getTeamColor, sortRosterEntries,
      renderPageBar, renderBackCircle, canManageEvents,
      renderAvatar, teamIconFor, formatTeamLabel
    } = ctx;
    if (!req) return "";
    const loc = getActiveLang();
    const pr = state.pendingReviewDraft || { leadIds: ["5A12"], selectedTeamIds: [], attachPastLesson: true };
    const chairs = sortRosterEntries(state.members.filter((m) => m.team === "主席"));
    const clashes = detectClashes(req.dateIso, req.startTime, req.endTime, state.events, state.pendingRequests, req.id);
    const lessonMatch = findMatchingPastLesson(req.categoryTag, req.category, state.issues, state.events);
    const lessonView = lessonMatch ? formatLessonDisplay(lessonMatch, loc) : null;
    const streamItems = (req.requestedStreams || []).map((s) => ({
      id: s,
      icon: s === "mc" ? ICONS.mic : (s === "bs" ? ICONS.stage : ICONS.hand),
      label: s === "mc" ? t("streamMc") : (s === "bs" ? t("streamBs") : t("streamRc"))
    }));
    const hostDisplay = formatTeacherName(req.hostCode, loc, state.teachers, req.hostName, req.hostNameEn);
    const venueDisplay = formatVenue(req.venue || "下禮堂", loc);
    const titleDisplay = formatRequestTitle(req, loc);
    const notesDisplay = formatRequestNotes(req, loc);
    const attachDisplay = formatRequestAttachment(req, loc);
    const urgentVisualSub = req.leadTimeTier === "urgent"
      ? `<span class="pending-urgent-icon" aria-label="${esc(t("tierBadgeUrgent"))}" title="${esc(t("tierBadgeUrgent"))}">${ICONS.alert}</span>`
      : "";
    const hostTitleAttr = req.isNewTeacher
      ? `${req.hostCode} · ${hostDisplay} (${t("newTeacherTag")})`
      : `${req.hostCode} · ${hostDisplay}`;
    const hostAvatarChipHtml = renderAvatar
      ? `
        <button type="button" class="avatar-icon-btn ${req.isNewTeacher ? "has-new-badge" : ""}" data-action="inspect-person" data-person-kind="teacher" data-person-id="${esc(req.hostCode)}" data-pending-id="${esc(req.id)}" aria-label="${esc(hostTitleAttr)}" title="${esc(hostTitleAttr)}">
          ${renderAvatar("teacher", req.hostCode, "chip", { fallbackName: req.hostName || hostDisplay })}
          ${req.isNewTeacher ? `<span class="avatar-new-badge" aria-hidden="true">+</span>` : ""}
        </button>
      `
      : "";
    const fmtTeam = (name) => (formatTeamLabel ? formatTeamLabel(name, loc) : name);

    return `
      ${renderPageBar({
        leftHtml: renderBackCircle("go-screen", 'data-screen="home"', true),
        centerTitle: t("reviewRequestTitle")
      })}
      <div class="page-scroll">
        <div class="page-inner event-overview-inner">
          <div class="page-header">
            <h1 class="page-title">${esc(titleDisplay)}</h1>
            <div class="page-subtitle pending-review-subtitle">
              <span>${esc(t("receiptStatusPending"))}</span>
              ${urgentVisualSub}
            </div>
          </div>

          <div class="overview-meta-grid">
            <div class="meta-row">
              ${ICONS.clock}
              <span class="overview-meta-text">${esc(formatShortDdMm(req.dateIso))} · ${esc(req.startTime || "07:45")}${req.endTime ? `–${esc(req.endTime)}` : ""}</span>
            </div>
            <div class="meta-row" data-meta-group="teachers" aria-label="${esc(t("factHost"))}">
              ${ICONS.people}
              <div class="overview-chips-cell">
                ${hostAvatarChipHtml}
              </div>
            </div>

            <div class="meta-row">
              ${ICONS.pin}
              <span class="overview-meta-text">${esc(venueDisplay)}</span>
            </div>
            <div class="meta-row" data-meta-group="streams" aria-label="${esc(t("factSupport"))}">
              ${ICONS.flag}
              <div class="overview-chips-cell">
                ${streamItems.map((st) => `
                  <span class="stream-icon-badge" aria-label="${esc(st.label)}" title="${esc(st.label)}">${st.icon}</span>
                `).join("")}
              </div>
            </div>
          </div>

          ${(notesDisplay || attachDisplay) ? `
            <div class="pending-detail-notes">
              ${notesDisplay ? `<div class="pending-note-row">${ICONS.doc}<span>${esc(notesDisplay)}</span></div>` : ""}
              ${attachDisplay ? `<div class="pending-note-row">${ICONS.clip}<span>${esc(attachDisplay)}</span></div>` : ""}
            </div>
          ` : ""}

          ${clashes.map((c) => `
            <div class="intake-inline-alert">
              ${ICONS.alert}
              <span>${esc(c.kind === "special" ? t("clashSameDaySpecial", { title: c.title }) : t("clashTimeOverlap", { title: c.title, time: c.time }))}</span>
            </div>
          `).join("")}

          ${canManageEvents ? `
            <section class="ed-section">
              <div class="section-eyebrow">${esc(t("eventLead"))}</div>
              <div class="lead-pick-group" role="group" aria-label="${esc(t("eventLead"))}">
                ${chairs.map((m) => {
                  const active = (pr.leadIds || []).includes(m.id);
                  return `
                    <button type="button" class="lead-pick-chip ${renderAvatar ? "has-avatar" : ""} ${active ? "selected" : ""}" data-action="pr-toggle-lead" data-lead-id="${esc(m.id)}" aria-pressed="${active}">
                      ${renderAvatar ? renderAvatar("student", m.id, "sm", { memberObj: m }) : ""}
                      <span>${esc(m.name)}</span>
                    </button>
                  `;
                }).join("")}
              </div>
            </section>

            <section class="ed-section">
              <div class="section-eyebrow">${esc(t("dutyTeams"))}</div>
              <div class="team-tile-grid" role="group" aria-label="${esc(t("dutyTeams"))}">
                ${TEAMS.map((tm) => {
                  const active = (pr.selectedTeamIds || []).includes(tm.id);
                  return `
                    <button type="button" class="team-tile ${active ? "selected" : ""}" style="--tile-color:${getTeamColor(tm.name)};" data-action="pr-toggle-team" data-team-id="${esc(tm.id)}" aria-pressed="${active}">
                      <span class="team-tile-dot" aria-hidden="true"></span>
                      <span>${esc(fmtTeam(tm.name))}</span>
                    </button>
                  `;
                }).join("")}
              </div>
            </section>

            ${lessonMatch ? `
              <section class="ed-section">
                <div class="carryover-note pending-lesson-note ${pr.attachPastLesson ? "" : "is-off"}">
                  <span class="carryover-caption">${esc(t("matchedPastLesson"))} · ${esc(lessonMatch.sourceEvent.sourceDate || formatShortDdMm(lessonMatch.sourceEvent.dateIso))} ${esc(lessonView.sourceName)}</span>
                  <div class="carryover-text">${esc(lessonView.fix)}</div>
                </div>
                <div class="hig-form-group">
                  <div class="hig-form-row hig-toggle-row" data-action="pr-toggle-lesson">
                    <span class="hig-row-title">${esc(t("attachToBrief"))}</span>
                    <button type="button" class="hig-switch ${pr.attachPastLesson ? "on" : ""}" role="switch" aria-checked="${Boolean(pr.attachPastLesson)}" aria-label="${esc(t("attachToBrief"))}" tabindex="-1"></button>
                  </div>
                </div>
              </section>
            ` : ""}
          ` : ""}
        </div>
      </div>

      <div class="bottom-dock">
        <div class="bottom-dock-inner">
          ${canManageEvents ? `
            <div class="bottom-dock-pair">
              <button type="button" class="capsule-btn tonal" data-action="open-decline-alert" data-pending-id="${esc(req.id)}">${esc(t("declineRequest"))}</button>
              <button type="button" class="capsule-btn primary" data-action="confirm-pending-request" data-pending-id="${esc(req.id)}">${esc(t("confirmOpenEvent"))}</button>
            </div>
          ` : `
            <button type="button" class="capsule-btn danger intake-dock-solo" data-action="withdraw-pending-request" data-pending-id="${esc(req.id)}">${esc(t("withdrawRequest"))}</button>
          `}
        </div>
      </div>
    `;
  }

  function renderTeamsPackModal(modal, ctx) {
    const { t, ICONS, renderSheetShell, closeBtn } = ctx;
    return renderSheetShell({
      headerHtml: `
        <div>
          <h1 id="dialog-title" class="dialog-title">${esc(t("teamsPackTitle"))}</h1>
          <div class="dialog-subtitle">${esc(modal.groupName)}</div>
        </div>
        ${closeBtn}
      `,
      bodyHtml: `
        <pre class="teams-pack-preview">${esc(modal.packText)}</pre>
      `,
      footerHtml: `
        <button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("openEventBtn"))}</button>
        <button type="button" class="capsule-btn primary" data-action="copy-full-teams-pack">${ICONS.copy}<span>${esc(t("copySetupMessage"))}</span></button>
      `
    });
  }

  function renderDeclineAlertModal(modal, ctx) {
    const { t, ICONS, renderSheetShell, closeBtn, state } = ctx;
    const loc = getActiveLang();
    const req = state && Array.isArray(state.pendingRequests)
      ? state.pendingRequests.find((r) => r.id === modal.pendingId)
      : null;
    const reqSub = req
      ? [formatRequestTitle(req, loc), formatShortDdMm(req.dateIso)].filter(Boolean).join(" · ")
      : "";
    const reasons = [
      { id: "clash", label: t("declineReasonClash") },
      { id: "short_notice", label: t("declineReasonShortNotice") },
      { id: "info_needed", label: t("declineReasonInfoNeeded") }
    ];
    const bodyHtml = `
      <div class="decline-chip-row" role="radiogroup" aria-label="${esc(t("declineAlertTitle"))}">
        ${reasons.map((r) => `
          <button type="button" role="radio" aria-checked="${modal.reason === r.id}" class="decline-chip ${modal.reason === r.id ? "active" : ""}" data-action="decline-pick-reason" data-reason="${r.id}">${esc(r.label)}</button>
        `).join("")}
      </div>
      <button type="button" class="decline-reply-row" data-action="copy-decline-reply">
        <span class="decline-reply-lead">
          ${ICONS.copy}
          <span>${esc(t("copyDeclineReply"))}</span>
        </span>
        <span class="decline-reply-trail">${esc(t("copy"))}</span>
      </button>
    `;
    const footerHtml = `
      <button type="button" class="capsule-btn tonal" data-action="close-modal">${esc(t("cancel"))}</button>
      <button type="button" class="capsule-btn danger" data-action="confirm-decline-request">${esc(t("confirmDeclineBtn"))}</button>
    `;
    if (typeof renderSheetShell === "function") {
      return renderSheetShell({
        headerHtml: `
          <div>
            <h1 id="dialog-title" class="dialog-title">${esc(t("declineAlertTitle"))}</h1>
            ${reqSub ? `<div class="dialog-subtitle">${esc(reqSub)}</div>` : ""}
          </div>
          ${closeBtn || ""}
        `,
        bodyHtml,
        footerHtml
      });
    }
    return `
      <div class="alert-shell">
        <div class="alert-copy">
          <h1 id="dialog-title" class="alert-title">${esc(t("declineAlertTitle"))}</h1>
          ${reqSub ? `<p class="alert-body">${esc(reqSub)}</p>` : ""}
          ${bodyHtml}
        </div>
        <div class="alert-actions">${footerHtml}</div>
      </div>
    `;
  }

  function renderDebriefQuickChips(fixText, t) {
    const chips = DATA.DEBRIEF_QUICK_CHIPS || [];
    return `
      <div class="debrief-chip-row">
        ${chips.map((c) => {
          const active = c.isSmooth
            ? (fixText.trim() === t("debriefSmooth"))
            : (c.prefix && fixText.includes(c.prefix));
          return `
            <button type="button" class="debrief-quick-chip ${active ? "active" : ""}" data-action="debrief-apply-chip" data-chip-id="${esc(c.id)}">
              ${esc(t(c.labelKey))}
            </button>
          `;
        }).join("")}
      </div>
    `;
  }

  function applyParsedToDraft(draft, rawText, venues) {
    const res = parseNoticeText(rawText, venues);
    if (!res.filledCount) return { filledKeys: [], filledCount: 0 };
    const f = res.fields;
    if (f.title) draft.title = f.title;
    if (f.dateIso) draft.dateIso = f.dateIso;
    if (f.startTime) draft.startTime = f.startTime;
    if (f.endTime) draft.endTime = f.endTime;
    if (f.venue) draft.venue = f.venue;
    if (f.track) draft.track = f.track;
    if (f.category) draft.category = f.category;
    if (f.categoryTag) draft.categoryTag = f.categoryTag;
    if (f.requestedStreams && f.requestedStreams.length) draft.requestedStreams = [...f.requestedStreams];
    if (f.docFlags) draft.docFlags = { ...draft.docFlags, ...f.docFlags };
    if (f.notes) draft.notes = f.notes;
    draft.parseState = "parsed";
    draft.parsedCount = res.filledCount;
    const tier = draft.dateIso ? getLeadTimeTier(calcSchoolDays(TODAY_DEMO_ISO, draft.dateIso)).tier : "none";
    if (tier === "basic" || tier === "urgent") {
      draft.prepFlags = { draftScript: false, rehearsal: false };
    }
    return res;
  }

  function applyPresetToDraft(draft, preset, t) {
    if (!preset) return;
    draft.activePresetId = preset.id;
    const presetTitle = t ? t(preset.labelKey) : preset.category;
    if (!String(draft.title || "").trim()) draft.title = presetTitle;
    draft.category = preset.category;
    draft.categoryTag = preset.categoryTag;
    draft.track = preset.track;
    draft.startTime = preset.startTime;
    draft.endTime = preset.endTime;
    if (!String(draft.venue || "").trim() || draft.activePresetId) draft.venue = preset.venue;
    draft.requestedStreams = [...(preset.streams || ["mc", "bs"])];
    draft.docFlags = { ...(preset.docs || { script: true, awardees: false, guests: false }) };
  }

  function pickRotationTeamsForStreams(streams, recommendedSet, teams) {
    const req = Array.isArray(streams) && streams.length ? streams : ["mc", "bs"];
    const rec = Array.from(recommendedSet || []);
    const chosen = [];
    req.forEach((prefix) => {
      const hit = rec.find((tid) => tid.startsWith(`${prefix}-`));
      if (hit) chosen.push(hit);
      else {
        const fallback = (teams || []).find((tm) => tm.id.startsWith(`${prefix}-`));
        if (fallback) chosen.push(fallback.id);
      }
    });
    return Array.from(new Set(chosen));
  }

  function initPendingReviewDraft(req, api) {
    const rec = api.getRecommendedTeamIds(null);
    return {
      leadIds: [api.isLead() ? api.getCurrentActorId() : "5A12"],
      selectedTeamIds: pickRotationTeamsForStreams(req.requestedStreams, rec, api.TEAMS),
      attachPastLesson: true
    };
  }

  function promoteRequestToEvent(req, prDraft, api) {
    const { state, t, TEAMS } = api;
    let newPassword = "";
    const existingTeacher = state.teachers.find((tc) => tc.code === req.hostCode);
    if (!existingTeacher && req.hostCode) {
      newPassword = `CA-${req.hostCode}-26`;
      const cleanName = req.hostName || req.hostCode;
      state.teachers.push({
        code: req.hostCode,
        name: cleanName,
        englishName: cleanName,
        role: "Host Teacher",
        department: "Subject Department",
        avatar: cleanName.charAt(0)
      });
    }
    const dateMeta = api.formatDateRangeMeta(req.dateIso, "");
    const leadIds = (prDraft && Array.isArray(prDraft.leadIds) && prDraft.leadIds.length)
      ? Array.from(new Set(prDraft.leadIds))
      : ["5A12"];
    const leadMem = api.getMember(leadIds[0]) || state.members[0];
    const leadDisplay = leadIds.map((id) => {
      const lm = api.getMember(id) || api.SEED_MEMBERS_BY_ID.get(id);
      return lm ? `${lm.name} ${lm.id}` : id;
    }).join("、");
    const teacherCodes = Array.from(new Set(["LFL", req.hostCode, req.submittedBy].filter(Boolean)));
    const teamIds = (prDraft && Array.isArray(prDraft.selectedTeamIds) && prDraft.selectedTeamIds.length)
      ? prDraft.selectedTeamIds
      : pickRotationTeamsForStreams(req.requestedStreams, api.getRecommendedTeamIds(null), TEAMS);
    const lessonMatch = (prDraft && prDraft.attachPastLesson)
      ? findMatchingPastLesson(req.categoryTag, req.category, state.issues, state.events)
      : null;
    const opsParts = [req.notes || "按當值名單分工及準備器材。"];
    if (req.urgentReason) opsParts.push(`緊急支援原因：${formatUrgentReason(req.urgentReason, t)}`);
    if (lessonMatch) opsParts.push(`上屆備忘（${lessonMatch.sourceEvent.name}）：${lessonMatch.issue.fix}`);
    const timeRange = [req.startTime, req.endTime].filter(Boolean).join("–") || "07:45–08:30";
    const newId = "ev-req-" + Date.now();
    const newEv = {
      id: newId,
      name: req.title,
      category: req.category || "早會頒獎",
      categoryTag: req.categoryTag || "assembly",
      track: req.track || "Standard",
      isPast: false,
      dateIso: req.dateIso,
      endDateIso: "",
      dateShort: dateMeta.dateShort,
      dateStamp: dateMeta.dateStamp,
      date: dateMeta.date,
      assembly: req.startTime || "07:45",
      timeRange,
      venue: req.venue || "下禮堂",
      leadId: leadMem.id,
      leadIds,
      lead: leadDisplay,
      teacherCodes,
      hostTeacher: `${req.hostCode} ${req.hostName}`,
      caTeacher: "LFL Ms. Lau",
      guest: "主禮嘉賓",
      briefApproved: true,
      briefApprovedAt: `${api.getCurrentActorId()} Confirmed`,
      brief: {
        timeVenue: `${timeRange} ${req.venue || "下禮堂"}`,
        scale: `${req.title}（${req.hostName}）`,
        operations: opsParts.join("\n\n"),
        contact: `${leadMem.id} ${leadMem.name}、${req.hostCode} ${req.hostName}`
      },
      noticeFields: { time: req.startTime || "07:45", venue: req.venue || "下禮堂", contact: `${leadMem.id} ${leadMem.name}` },
      enabledModules: { ...(req.docFlags || { script: true, awardees: false, guests: false }) },
      materials: (req.materials || []).filter((m) => m.title || m.url || m.fileName).map((m, i) => ({
        id: m.id || `mat-req-${Date.now()}-${i}`,
        kind: m.kind || "link",
        title: m.title || m.fileName || m.url,
        fileName: m.fileName || "",
        fileSize: m.fileSize || 0,
        url: m.url || ""
      }))
    };
    if (newEv.enabledModules.script) {
      newEv.script = { opening: `各位老師、各位同學，早晨。今日將進行${req.title}。`, handoverNote: "", closing: `多謝各位支持${req.title}。` };
    }
    if (newEv.enabledModules.guests) newEv.guests = [{ name: "主禮嘉賓", title: "主禮嘉賓", role: "嘉賓", arrived: false }];
    if (newEv.enabledModules.awardees) newEv.awardRounds = [{ id: `r-${Date.now()}`, title: "第一輪獎項", leadIn: "以下頒發獎項：", note: "", awardees: [] }];
    if (newEv.track === "Standard") {
      newEv.dutyTeams = teamIds.map((tid) => {
        const tm = TEAMS.find((x) => x.id === tid);
        if (!tm) return null;
        const membersInTeam = state.members.filter((m) => m.team === tm.name);
        return {
          teamId: tm.id, teamName: tm.name, coLeads: tm.leads.join("、"),
          members: membersInTeam.map((m, idx) => ({
            id: m.id, role: idx < 4 ? (m.role === "組員" ? "當值支援" : m.role) : "本場輪休",
            onDuty: idx < 4, status: idx < 4 ? "attended" : "excluded"
          }))
        };
      }).filter(Boolean);
    } else {
      newEv.corePosts = [{ id: leadMem.id, role: "現場總台負責", status: "attended" }];
      newEv.poolShifts = [{
        id: `shift-${Date.now()}`, jobType: "reception", title: `${req.title}接待及場務更`,
        time: timeRange, venue: newEv.venue, contactId: leadMem.id, contact: `${leadMem.id} ${leadMem.name}`,
        target: 6, desc: "負責現場接待及人流引導。", authority: ["人流增加時可主動開新隊分流"], claimedIds: [leadMem.id], status: {}
      }];
    }
    state.events.unshift(newEv);
    req.status = "CONFIRMED";
    req.resolvedBy = api.getCurrentActorId();
    req.resolvedEventId = newEv.id;
    state.selectedEventId = newEv.id;
    state.screen = "event";
    const pack = buildTeamsSetupPack(newEv, req.hostCode, newPassword, t, "https://ca.tmcss.edu.hk");
    state.modal = {
      type: "teams-pack",
      groupName: pack.groupName,
      packText: pack.text,
      newPassword,
      hostName: req.hostName,
      hostCode: req.hostCode
    };
    return newEv;
  }

  function handleAction(action, target, api) {
    const { state, t } = api;
    const triggerPulse = (keys) => {
      state.intakePulseFields = keys || [];
      setTimeout(() => { state.intakePulseFields = []; }, 1300);
    };

    if (action === "demo-v28-flow") {
      api.closeOpenPopovers();
      const flow = target.dataset.flow;
      if (flow === "first-apply") {
        state.routeMode = "apply";
        state.applyToken = api.INTAKE_STAFF_TOKEN;
        state.intakeReceipt = null;
        state.intakeDraft = createIntakeDraft({ isTeacher: false, isHost: false });
        try { window.history.replaceState({}, "", `/?route=apply&staff=${api.INTAKE_STAFF_TOKEN}`); } catch {}
        api.render({ resetScroll: true });
        return true;
      }
      state.routeMode = "app";
      state.intakeReceipt = null;
      try { window.history.replaceState({}, "", "/"); } catch {}
      if (flow === "returning-smk") {
        state.persona = "host";
        state.hostTeacherCode = "SMK";
        state.screen = api.isDesktop() ? "event" : "home";
        api.render({ resetScroll: true });
        api.showToast(t("demoFlowReturningSmk"), null, "info");
        return true;
      }
      if (flow === "ca-gatekeeper") {
        state.persona = "teacher";
        state.returnScreen = api.isDesktop() ? "event" : "home";
        state.intakeDraft = createIntakeDraft({ isTeacher: true, isHost: false, actorCode: "LFL" });
        state.intakeInitialJson = JSON.stringify(state.intakeDraft);
        state.screen = "intake";
        api.render({ resetScroll: true });
        api.showToast(t("demoFlowCaGatekeeper"), null, "info");
        return true;
      }
      if (flow === "chair-pending") {
        state.persona = "lead";
        if (!state.pendingRequests.some((r) => r.status === "PENDING")) {
          state.pendingRequests = JSON.parse(JSON.stringify(api.SEED_PENDING_REQUESTS));
        }
        const preferred = state.pendingRequests.find((r) => r.status === "PENDING" && r.id === "REQ-1218")
          || state.pendingRequests.find((r) => r.status === "PENDING");
        if (preferred) {
          state.selectedPendingId = preferred.id;
          state.pendingReviewDraft = initPendingReviewDraft(preferred, api);
          state.screen = "pending-review";
        } else {
          state.screen = api.isDesktop() ? "event" : "home";
        }
        api.render({ resetScroll: true });
        api.showToast(t("demoFlowChairPending"), null, "info");
        return true;
      }
      return true;
    }

    if (action === "intake-go-signin") {
      state.routeMode = "app";
      state.intakeReceipt = null;
      state.intakeDraft = null;
      try { window.history.replaceState({}, "", "/"); } catch {}
      state.screen = api.isDesktop() ? "event" : "home";
      api.render({ resetScroll: true });
      return true;
    }

    if (action === "open-intake") {
      api.closeOpenPopovers();
      state.returnScreen = state.screen;
      state.intakeReceipt = null;
      state.intakeDraft = createIntakeDraft({ isTeacher: api.isTeacher(), isHost: api.isHostTeacher(), actorCode: api.getCurrentActorId() });
      state.intakeInitialJson = JSON.stringify(state.intakeDraft);
      state.screen = "intake";
      api.render({ resetScroll: true });
      return true;
    }

    if (action === "cancel-intake") {
      const leave = () => {
        state.intakeDraft = null;
        state.intakeInitialJson = "";
        state.intakeReceipt = null;
        state.screen = state.returnScreen || (api.isDesktop() ? "event" : "home");
        api.render({ resetScroll: true });
      };
      const dirty = !state.intakeReceipt && state.intakeDraft && state.intakeInitialJson && JSON.stringify(state.intakeDraft) !== state.intakeInitialJson;
      if (dirty) {
        api.openConfirmDialog({
          title: t("discardTitle"), msg: t("discardMsg"),
          confirmLabel: t("discard"), cancelLabel: t("keepEditing"), danger: true, onConfirm: leave
        });
      } else leave();
      return true;
    }

    if (action === "copy-intake-link") {
      api.closeOpenPopovers();
      const url = `https://ca.tmcss.edu.hk/apply?staff=${api.INTAKE_STAFF_TOKEN}`;
      api.copyText(t("intakeDeflectReply", { url }), t("copyIntakeLink"), t("toastCopiedIntakeLink"));
      return true;
    }

    if (action === "copy-arrival-notice") {
      const ev = state.events.find((x) => x.id === target.dataset.event) || api.getCurrentEvent();
      if (!ev) return true;
      const msg = buildArrivalNotice(ev, t, api.cleanEventTitle(ev), "https://ca.tmcss.edu.hk");
      api.copyText(msg, t("copyArrivalNotice"), t("toastCopiedArrivalNotice"));
      return true;
    }

    if (action === "debrief-apply-chip") {
      const chip = (api.DEBRIEF_QUICK_CHIPS || []).find((c) => c.id === target.dataset.chipId);
      if (!chip) return true;
      const smooth = t("debriefSmooth");
      if (chip.isSmooth) {
        state.closeout.fix = smooth;
      } else {
        let cur = String(state.closeout.fix || "").trim();
        if (cur === smooth) cur = "";
        if (!cur.includes(chip.prefix)) {
          state.closeout.fix = cur ? `${cur}\n${chip.prefix}` : chip.prefix;
        }
      }
      api.render();
      return true;
    }

    if (action === "ed-duplicate-template" && state.eventEditor) {
      api.closeOpenPopovers();
      const tpl = state.events.find((x) => x.id === target.dataset.templateId);
      if (!tpl) return true;
      const ed = state.eventEditor;
      ed.track = tpl.track || "Standard";
      ed.category = tpl.category || "早會頒獎";
      ed.assembly = tpl.assembly || "07:45";
      ed.venue = tpl.venue || "下禮堂";
      ed.enabledModules = { ...api.getEventEnabledModules(tpl) };
      ed.materials = (tpl.materials || []).map((m, i) => ({
        id: `mat-dup-${Date.now()}-${i}`,
        kind: m.kind || "link",
        title: m.title || "",
        fileName: m.fileName || "",
        fileSize: m.fileSize || 0,
        url: m.url || ""
      }));
      const rec = Array.from(api.getRecommendedTeamIds(null));
      ed.selectedTeamIds = rec.length ? rec : ["mc-a", "bs-a"];
      if (tpl.poolShifts && tpl.poolShifts.length) {
        ed.shifts = tpl.poolShifts.map((s, i) => ({
          id: `shift-dup-${Date.now()}-${i}`, jobType: s.jobType || api.inferShiftJobType(s.title), title: s.title, target: Number(s.target) || 6
        }));
      }
      api.render();
      api.showToast(t("toastDuplicatedTemplate", { name: api.cleanEventTitle(tpl) }));
      return true;
    }

    return handleIntakeAndPendingAction(action, target, api, triggerPulse);
  }

  function handleIntakeAndPendingAction(action, target, api, triggerPulse) {
    const { state, t } = api;
    const draft = state.intakeDraft;

    if (action === "intake-next-step" && draft) {
      const cur = Math.min(3, Math.max(1, Number(draft.step) || 1));
      const isCaActor = state.routeMode !== "apply" && Boolean(api.isTeacher && api.isTeacher());
      const meta = getIntakeStepMeta(draft, state, isCaActor);
      if (cur === 1 && !meta.step1Valid) return true;
      if (cur === 2 && !meta.step2Valid) return true;
      draft.step = Math.min(3, cur + 1);
      api.render({ resetScroll: true });
      return true;
    }
    if (action === "intake-prev-step" && draft) {
      const cur = Math.min(3, Math.max(1, Number(draft.step) || 1));
      draft.step = Math.max(1, cur - 1);
      api.render({ resetScroll: true });
      return true;
    }
    if (action === "intake-go-step" && draft) {
      const nextStep = Math.min(3, Math.max(1, Number(target.dataset.step) || 1));
      const cur = Math.min(3, Math.max(1, Number(draft.step) || 1));
      const isCaActor = state.routeMode !== "apply" && Boolean(api.isTeacher && api.isTeacher());
      const meta = getIntakeStepMeta(draft, state, isCaActor);
      if (nextStep > cur) {
        if (nextStep >= 2 && !meta.step1Valid) return true;
        if (nextStep >= 3 && !meta.step2Valid) return true;
      }
      draft.step = nextStep;
      api.render({ resetScroll: true });
      return true;
    }
    if (action === "intake-paste-demo" && draft) {
      const loc = getActiveLang();
      draft.rawNotice = (loc === "en" && DATA.DEMO_NOTICE_SAMPLE_EN) ? DATA.DEMO_NOTICE_SAMPLE_EN : api.DEMO_NOTICE_SAMPLE;
      const res = applyParsedToDraft(draft, draft.rawNotice, api.TMCSS_VENUES);
      triggerPulse(res.filledKeys);
      api.render();
      return true;
    }
    if (action === "intake-clear-drop" && draft) {
      draft.rawNotice = "";
      draft.parseState = "";
      draft.parsedCount = 0;
      draft.attachmentName = "";
      api.render();
      return true;
    }
    if (action === "intake-pick-file") {
      document.getElementById("intake-file-input")?.click();
      return true;
    }
    if (action === "intake-remove-file" && draft) {
      draft.attachmentName = "";
      api.render();
      return true;
    }
    if (action === "intake-apply-preset" && draft) {
      const preset = (api.EVENT_PRESETS || []).find((p) => p.id === target.dataset.presetId);
      applyPresetToDraft(draft, preset, t);
      api.render();
      return true;
    }
    if (action === "intake-set-mode" && draft) {
      draft.mode = target.dataset.mode === "behalf" ? "behalf" : "my";
      draft.hostCode = draft.mode === "my" ? api.getCurrentActorId() : "";
      draft.hostName = "";
      api.render();
      return true;
    }
    if (action === "intake-set-route" && draft) {
      draft.routeDest = target.dataset.route === "direct" ? "direct" : "queue";
      api.render();
      return true;
    }
    if (action === "intake-set-urgent-reason" && draft) {
      draft.urgentReason = target.dataset.reason || "";
      api.render();
      return true;
    }
    if (action === "intake-pick-venue" && draft) {
      draft.venue = canonicalVenue(target.dataset.venue || "");
      api.render();
      return true;
    }
    if (action === "intake-toggle-stream" && draft) {
      const st = target.dataset.stream;
      const idx = draft.requestedStreams.indexOf(st);
      if (idx >= 0) {
        if (draft.requestedStreams.length > 1) draft.requestedStreams.splice(idx, 1);
      } else draft.requestedStreams.push(st);
      const grp = target.closest(".choice-group");
      if (grp) {
        grp.querySelectorAll('[data-action="intake-toggle-stream"]').forEach((btn) => {
          const on = draft.requestedStreams.includes(btn.dataset.stream);
          btn.classList.toggle("active", on);
          btn.setAttribute("aria-pressed", String(on));
        });
      } else {
        api.render();
      }
      return true;
    }
    if (action === "intake-toggle-prep" && draft) {
      const key = target.dataset.prep;
      const tier = draft.dateIso ? getLeadTimeTier(calcSchoolDays(TODAY_DEMO_ISO, draft.dateIso)).tier : "none";
      if (tier === "basic" || tier === "urgent") return true;
      draft.prepFlags[key] = !draft.prepFlags[key];
      const sw = target.querySelector(".hig-switch");
      if (sw) {
        const on = Boolean(draft.prepFlags[key]);
        sw.classList.toggle("on", on);
        sw.setAttribute("aria-checked", String(on));
      } else {
        api.render();
      }
      return true;
    }
    if (action === "intake-pick-mat-file" && draft) {
      document.getElementById("intake-mat-file-input")?.click();
      return true;
    }
    if (action === "intake-add-material" && draft) {
      draft.materials.push({ id: `imat-${Date.now()}-${draft.materials.length}`, kind: "link", title: "", url: "" });
      api.render();
      return true;
    }
    if (action === "intake-remove-material" && draft) {
      const idx = Number(target.dataset.matIdx);
      if (idx >= 0) draft.materials.splice(idx, 1);
      api.render();
      return true;
    }
    if (action === "intake-ignore-duplicate" && draft) {
      draft.ignoreDuplicate = true;
      api.render();
      return true;
    }
    if (action === "intake-view-duplicate") {
      const kind = target.dataset.dupKind;
      const id = target.dataset.dupId;
      state.routeMode = "app";
      if (kind === "pending") {
        const req = state.pendingRequests.find((r) => r.id === id);
        if (req) {
          state.selectedPendingId = req.id;
          state.pendingReviewDraft = initPendingReviewDraft(req, api);
          state.screen = "pending-review";
        }
      } else if (id) {
        state.selectedEventId = id;
        state.screen = "event";
      }
      api.render({ resetScroll: true });
      return true;
    }
    if (action === "intake-contact-ca" && draft) {
      const loc = getActiveLang();
      const msg = t("urgentContactMsg", {
        title: draft.title || t("intakeTitle"),
        date: formatShortDdMm(draft.dateIso),
        time: [draft.startTime, draft.endTime].filter(Boolean).join("–"),
        venue: formatVenue(draft.venue || "下禮堂", loc)
      });
      api.copyText(msg, t("contactCaBtn"), t("toastCopiedUrgentMsg"));
      return true;
    }
    if (action === "intake-contact-ca-receipt" && state.intakeReceipt) {
      const rec = state.intakeReceipt;
      const loc = getActiveLang();
      const msg = t("urgentContactMsg", {
        title: rec.title || t("intakeTitle"),
        date: formatShortDdMm(rec.dateIso),
        time: [rec.startTime, rec.endTime].filter(Boolean).join("–"),
        venue: formatVenue(rec.venue || "下禮堂", loc)
      });
      api.copyText(msg, t("contactCaBtn"), t("toastCopiedUrgentMsg"));
      return true;
    }
    if (action === "intake-submit-another") {
      state.intakeReceipt = null;
      state.intakeDraft = createIntakeDraft({ isTeacher: api.isTeacher(), isHost: api.isHostTeacher(), actorCode: api.getCurrentActorId() });
      api.render({ resetScroll: true });
      return true;
    }
    if (action === "intake-submit" && draft) {
      const normCode = normalizeTeacherCode(draft.hostCode);
      const known = findKnownTeacherByCode(normCode, state);
      const days = calcSchoolDays(TODAY_DEMO_ISO, draft.dateIso);
      const tier = getLeadTimeTier(days).tier;
      const displayName = known ? known.name : formatTeacherDisplayName(draft.hostName, draft.hostTitle);
      const req = {
        id: `REQ-${String(Date.now()).slice(-4)}`,
        status: "PENDING",
        title: String(draft.title || "").trim(),
        category: draft.category || "早會頒獎",
        categoryTag: draft.categoryTag || "assembly",
        dateIso: draft.dateIso,
        startTime: draft.startTime || "07:45",
        endTime: draft.endTime || "08:30",
        venue: canonicalVenue(String(draft.venue || "").trim()) || "下禮堂",
        track: draft.track || "Standard",
        leadTimeTier: tier === "urgent" ? "urgent" : (tier === "basic" ? "basic" : "standard"),
        urgentReason: "",
        requestedStreams: [...(draft.requestedStreams || ["mc", "bs"])],
        docFlags: { ...(draft.docFlags || { script: true, awardees: false, guests: false }) },
        prepFlags: { ...(draft.prepFlags || { draftScript: false, rehearsal: false }) },
        notes: String(draft.notes || "").trim(),
        attachmentName: draft.attachmentName || "",
        materials: (draft.materials || []).filter((m) => m.title || m.url || m.fileName),
        hostCode: normCode,
        hostName: displayName,
        hostTitle: draft.hostTitle || "老師",
        isNewTeacher: !known || Boolean(known.isFromPending),
        submittedBy: state.routeMode === "apply" ? normCode : api.getCurrentActorId(),
        createdAt: new Date().toISOString(),
        resolvedBy: "",
        resolvedEventId: "",
        declineReason: ""
      };
      state.pendingRequests.unshift(req);
      state.intakeReceipt = req;
      api.render({ resetScroll: true });
      return true;
    }

    if (action === "open-pending-review") {
      const req = state.pendingRequests.find((r) => r.id === target.dataset.pendingId);
      if (!req) return true;
      state.selectedPendingId = req.id;
      state.pendingReviewDraft = initPendingReviewDraft(req, api);
      state.screen = "pending-review";
      api.render({ resetScroll: true });
      return true;
    }
    if (action === "pr-toggle-lead" && state.pendingReviewDraft) {
      const lid = target.dataset.leadId;
      const list = state.pendingReviewDraft.leadIds;
      const idx = list.indexOf(lid);
      if (idx >= 0) { if (list.length > 1) list.splice(idx, 1); } else list.push(lid);
      const grp = target.closest(".lead-pick-group");
      if (grp) {
        grp.querySelectorAll('[data-action="pr-toggle-lead"]').forEach((btn) => {
          const on = list.includes(btn.dataset.leadId);
          btn.classList.toggle("selected", on);
          btn.setAttribute("aria-pressed", String(on));
        });
      } else {
        api.render();
      }
      return true;
    }
    if (action === "pr-toggle-team" && state.pendingReviewDraft) {
      const tid = target.dataset.teamId;
      const list = state.pendingReviewDraft.selectedTeamIds;
      const idx = list.indexOf(tid);
      if (idx >= 0) list.splice(idx, 1); else list.push(tid);
      const on = list.includes(tid);
      target.classList.toggle("selected", on);
      target.setAttribute("aria-pressed", String(on));
      return true;
    }
    if (action === "pr-toggle-lesson" && state.pendingReviewDraft) {
      state.pendingReviewDraft.attachPastLesson = !state.pendingReviewDraft.attachPastLesson;
      const on = Boolean(state.pendingReviewDraft.attachPastLesson);
      const sw = target.querySelector(".hig-switch");
      if (sw) {
        sw.classList.toggle("on", on);
        sw.setAttribute("aria-checked", String(on));
      }
      const sec = target.closest(".ed-section");
      const note = sec ? sec.querySelector(".carryover-note") : null;
      if (note) note.classList.toggle("is-off", !on);
      return true;
    }
    if (action === "confirm-pending-request") {
      const req = state.pendingRequests.find((r) => r.id === target.dataset.pendingId);
      if (!req) return true;
      promoteRequestToEvent(req, state.pendingReviewDraft, api);
      api.render({ resetScroll: true });
      api.showToast(t("toastEventActivated"));
      return true;
    }
    if (action === "withdraw-pending-request") {
      const req = state.pendingRequests.find((r) => r.id === target.dataset.pendingId);
      if (req) req.status = "WITHDRAWN";
      state.selectedPendingId = "";
      state.screen = api.isDesktop() ? "event" : "home";
      api.render({ resetScroll: true });
      api.showToast(t("toastRequestWithdrawn"), null, "info");
      return true;
    }
    if (action === "open-decline-alert") {
      state.modal = { type: "decline-request", pendingId: target.dataset.pendingId, reason: "clash" };
      api.renderModal();
      return true;
    }
    if (action === "decline-pick-reason" && state.modal && state.modal.type === "decline-request") {
      state.modal.reason = target.dataset.reason || "clash";
      api.renderModal();
      return true;
    }
    if (action === "copy-decline-reply" && state.modal && state.modal.type === "decline-request") {
      const loc = getActiveLang();
      const req = state.pendingRequests.find((r) => r.id === state.modal.pendingId);
      const rKey = state.modal.reason === "short_notice" ? "declineReasonShortNotice" : (state.modal.reason === "info_needed" ? "declineReasonInfoNeeded" : "declineReasonClash");
      const msg = t("declineReplyTemplate", {
        teacher: req ? formatTeacherName(req.hostCode, loc, state.teachers, req.hostName, req.hostNameEn) : "",
        title: req ? formatRequestTitle(req, loc) : "",
        date: req ? formatShortDdMm(req.dateIso) : "",
        reason: t(rKey)
      });
      api.copyText(msg, t("copyDeclineReply"));
      return true;
    }
    if (action === "confirm-decline-request" && state.modal && state.modal.type === "decline-request") {
      const req = state.pendingRequests.find((r) => r.id === state.modal.pendingId);
      if (req) { req.status = "DECLINED"; req.declineReason = state.modal.reason; }
      state.modal = null;
      state.selectedPendingId = "";
      state.screen = api.isDesktop() ? "event" : "home";
      api.render({ resetScroll: true });
      api.showToast(t("toastRequestDeclined"), null, "info");
      return true;
    }
    if (action === "copy-teams-group-name" && state.modal && state.modal.type === "teams-pack") {
      api.copyText(state.modal.groupName, t("teamsGroupNameLabel"), t("toastCopiedTeamsPack"));
      return true;
    }
    if (action === "copy-full-teams-pack" && state.modal && state.modal.type === "teams-pack") {
      api.copyText(state.modal.packText, t("teamsPackTitle"), t("toastCopiedTeamsPack"));
      return true;
    }
    return false;
  }

  return {
    TODAY_DEMO_ISO,
    handleAction,
    initPendingReviewDraft,
    calcSchoolDays,
    getLeadTimeTier,
    normalizeTeacherCode,
    isValidTeacherCode,
    formatTeacherDisplayName,
    formatTeacherName,
    formatRequestTitle,
    formatVenue,
    canonicalVenue,
    parseNoticeText,
    extractFileText,
    detectClashes,
    detectDuplicateRequest,
    subtractMinutes,
    formatShortDdMm,
    formatCanonicalTeamsName,
    buildArrivalNotice,
    buildTeamsSetupPack,
    findMatchingPastLesson,
    getRecurringTemplates,
    applyParsedToDraft,
    applyPresetToDraft,
    pickRotationTeamsForStreams,
    createIntakeDraft,
    renderIntakeView,
    renderPendingTray,
    renderPendingReviewScreen,
    renderTeamsPackModal,
    renderDeclineAlertModal,
    renderDebriefQuickChips
  };
})();

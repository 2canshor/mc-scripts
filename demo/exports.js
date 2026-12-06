(() => {
  const encoder = new TextEncoder();

  // ===== ZERO-DEPENDENCY CRC-32 + STORE ZIP WRITER (UTF-8 FILENAMES) =====

  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function toUint8(data) {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    return encoder.encode(String(data ?? ""));
  }

  function dosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    const dosTime =
      ((date.getHours() & 0x1F) << 11) |
      ((date.getMinutes() & 0x3F) << 5) |
      ((date.getSeconds() >> 1) & 0x1F);
    const dosDate =
      (((year - 1980) & 0x7F) << 9) |
      (((date.getMonth() + 1) & 0x0F) << 5) |
      (date.getDate() & 0x1F);
    return { dosTime, dosDate };
  }

  function buildZipBytes(entries) {
    const now = dosDateTime();
    const locals = [];
    const centrals = [];
    let offset = 0;

    entries.forEach((entry) => {
      const nameBytes = encoder.encode(String(entry.name || "file.txt"));
      const dataBytes = toUint8(entry.data);
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes + name)
      const lh = new Uint8Array(30 + nameBytes.length);
      const lhv = new DataView(lh.buffer);
      lhv.setUint32(0, 0x04034B50, true); // PK\x03\x04
      lhv.setUint16(4, 20, true);         // version needed
      lhv.setUint16(6, 0x0800, true);     // UTF-8 filename flag
      lhv.setUint16(8, 0, true);          // method: Store (0)
      lhv.setUint16(10, now.dosTime, true);
      lhv.setUint16(12, now.dosDate, true);
      lhv.setUint32(14, crc, true);
      lhv.setUint32(18, size, true);
      lhv.setUint32(22, size, true);
      lhv.setUint16(26, nameBytes.length, true);
      lhv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      locals.push(lh, dataBytes);

      // Central directory header (46 bytes + name)
      const ch = new Uint8Array(46 + nameBytes.length);
      const chv = new DataView(ch.buffer);
      chv.setUint32(0, 0x02014B50, true); // PK\x01\x02
      chv.setUint16(4, 20, true);         // version made by
      chv.setUint16(6, 20, true);         // version needed
      chv.setUint16(8, 0x0800, true);     // UTF-8 flag
      chv.setUint16(10, 0, true);         // Store
      chv.setUint16(12, now.dosTime, true);
      chv.setUint16(14, now.dosDate, true);
      chv.setUint32(16, crc, true);
      chv.setUint32(20, size, true);
      chv.setUint32(24, size, true);
      chv.setUint16(28, nameBytes.length, true);
      chv.setUint16(30, 0, true);
      chv.setUint16(32, 0, true);
      chv.setUint16(34, 0, true);
      chv.setUint16(36, 0, true);
      chv.setUint32(38, 0, true);
      chv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centrals.push(ch);
      offset += lh.length + dataBytes.length;
    });

    const centralSize = centrals.reduce((sum, arr) => sum + arr.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054B50, true); // PK\x05\x06
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    locals.forEach((part) => { out.set(part, pos); pos += part.length; });
    centrals.forEach((part) => { out.set(part, pos); pos += part.length; });
    out.set(eocd, pos);
    return out;
  }

  function buildZipBlob(entries) {
    return new Blob([buildZipBytes(entries)], { type: "application/zip" });
  }

  // ===== HELPERS =====

  function xmlEsc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function htmlEsc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeFilename(str) {
    return String(str || "Export")
      .replace(/[\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Export";
  }

  function yymmddFromIso(dateIso) {
    const m = String(dateIso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${m[1].slice(-2)}${m[2]}${m[3]}`;
    const d = new Date();
    const yy = String(d.getFullYear()).slice(-2);
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yy}${mm}${dd}`;
  }

  // ===== ZERO-DEPENDENCY OOXML .DOCX BUILDER (AUTHENTIC CA BORDERLESS TYPOGRAPHY) =====

  const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const DOC_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Anthropic Serif Text Medium" w:hAnsi="Anthropic Serif Text Medium" w:eastAsia="Noto Serif TC" w:cs="Noto Serif TC"/>
        <w:color w:val="1A1A18"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="120" w:line="300" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:pPr><w:spacing w:before="80" w:after="100"/><w:keepNext/></w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Anthropic Serif Display Medium" w:hAnsi="Anthropic Serif Display Medium" w:eastAsia="Noto Serif TC"/>
      <w:b/>
      <w:sz w:val="40"/>
      <w:szCs w:val="40"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:pPr><w:spacing w:before="220" w:after="100"/><w:keepNext/></w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Anthropic Serif Display Medium" w:hAnsi="Anthropic Serif Display Medium" w:eastAsia="Noto Serif TC"/>
      <w:b/>
      <w:color w:val="6E5916"/>
      <w:sz w:val="26"/>
      <w:szCs w:val="26"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:pPr><w:spacing w:before="40" w:after="200"/><w:keepNext/></w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Anthropic Serif Display Medium" w:hAnsi="Anthropic Serif Display Medium" w:eastAsia="Noto Serif TC"/>
      <w:color w:val="5E5D57"/>
      <w:sz w:val="24"/>
      <w:szCs w:val="24"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Caption">
    <w:name w:val="Caption"/>
    <w:pPr><w:spacing w:after="80"/><w:keepNext/></w:pPr>
    <w:rPr>
      <w:i/>
      <w:color w:val="7F7F7F"/>
      <w:sz w:val="18"/>
      <w:szCs w:val="18"/>
    </w:rPr>
  </w:style>
</w:styles>`;

  function wParagraph(text, opts = {}) {
    const pPrParts = [];
    if (opts.style) pPrParts.push(`<w:pStyle w:val="${opts.style}"/>`);
    if (opts.align) pPrParts.push(`<w:jc w:val="${opts.align}"/>`);
    if (opts.spaceBefore !== undefined || opts.spaceAfter !== undefined) {
      const sb = opts.spaceBefore !== undefined ? ` w:before="${opts.spaceBefore}"` : "";
      const sa = opts.spaceAfter !== undefined ? ` w:after="${opts.spaceAfter}"` : "";
      pPrParts.push(`<w:spacing${sb}${sa} w:line="300" w:lineRule="auto"/>`);
    }
    if (opts.keepNext) pPrParts.push("<w:keepNext/>");
    const pPr = pPrParts.length ? `<w:pPr>${pPrParts.join("")}</w:pPr>` : "";

    const rPrParts = [];
    if (opts.bold) rPrParts.push("<w:b/>");
    if (opts.italic) rPrParts.push("<w:i/>");
    if (opts.strike) rPrParts.push("<w:strike/>");
    if (opts.color) rPrParts.push(`<w:color w:val="${opts.color}"/>`);
    if (opts.sz) rPrParts.push(`<w:sz w:val="${opts.sz}"/><w:szCs w:val="${opts.sz}"/>`);
    const rPr = rPrParts.length ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";

    const lines = String(text ?? "").split("\n");
    const runs = lines.map((line, idx) => {
      const br = idx > 0 ? "<w:br/>" : "";
      return `<w:r>${rPr}${br}<w:t xml:space="preserve">${xmlEsc(line)}</w:t></w:r>`;
    }).join("");
    return `<w:p>${pPr}${runs}</w:p>`;
  }

  function wBorderlessTable(colWidthsTwips, rowsXml) {
    const grid = colWidthsTwips.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
    const totalW = colWidthsTwips.reduce((a, b) => a + b, 0);
    return `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="${totalW}" w:type="dxa"/>
        <w:tblLayout w:type="fixed"/>
        <w:tblBorders>
          <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
          <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        </w:tblBorders>
        <w:tblCellMar>
          <w:top w:w="50" w:type="dxa"/>
          <w:bottom w:w="70" w:type="dxa"/>
          <w:left w:w="60" w:type="dxa"/>
          <w:right w:w="60" w:type="dxa"/>
        </w:tblCellMar>
      </w:tblPr>
      <w:tblGrid>${grid}</w:tblGrid>
      ${rowsXml.join("")}
    </w:tbl>`;
  }

  function wTableRow(cells) {
    return `<w:tr>${cells.map((c) => {
      const span = c.gridSpan && c.gridSpan > 1 ? `<w:gridSpan w:val="${c.gridSpan}"/>` : "";
      const fill = c.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill}"/>` : "";
      return `<w:tc><w:tcPr><w:tcW w:w="${c.width}" w:type="dxa"/>${span}${fill}</w:tcPr>${c.xml || wParagraph("")}</w:tc>`;
    }).join("")}</w:tr>`;
  }

  function buildDocxBytes(bodyXml) {
    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    return buildZipBytes([
      { name: "[Content_Types].xml", data: CONTENT_TYPES_XML },
      { name: "_rels/.rels", data: ROOT_RELS_XML },
      { name: "word/_rels/document.xml.rels", data: DOC_RELS_XML },
      { name: "word/styles.xml", data: STYLES_XML },
      { name: "word/document.xml", data: documentXml }
    ]);
  }

  // ===== DOCUMENT CONTENT BUILDERS =====

  function getMcNamesForEvent(ev, ctx) {
    const mcTeam = (ev.dutyTeams || []).find((t) => t.teamId === "mc-a" || t.teamId === "mc-b" || t.teamId === "mc-core" || String(t.teamName || "").includes("司儀"));
    if (!mcTeam) return [];
    return (mcTeam.members || [])
      .filter((m) => m.onDuty)
      .map((entry) => {
        const mem = ctx.getMember(entry.id);
        return { id: entry.id, name: mem ? mem.name : entry.id };
      });
  }

  function resolveSpeakerName(blk, ev, ctx) {
    if (!blk || !blk.speakerId) return "";
    const mem = ctx.getMember(blk.speakerId);
    return mem ? mem.name : blk.speakerId;
  }

  function buildBriefDocx(ev, ctx) {
    const title = ctx.cleanEventTitle(ev);
    const teachers = ctx.eventTeachersList(ev).map((code) => {
      const tch = ctx.getTeacher(code);
      return tch ? `${tch.name} (${code})` : code;
    }).join("、");
    const leadMem = ctx.getMember(ev.leadId);
    const leadLabel = leadMem ? `${leadMem.name} (${leadMem.id})` : (ev.lead || "");
    const parts = [
      wParagraph(title, { style: "Heading1" }),
      wParagraph(`${ev.dateStamp || ev.date || ""} ｜ 活動簡報`, { style: "Heading3" })
    ];

    const factRows = [
      ["集合時間", ev.assembly || "—"],
      ["地點", ev.venue || "—"],
      ["負責老師", teachers || "—"],
      ["負責主席", leadLabel || "—"],
      ["時間及地點", (ev.brief && ev.brief.timeVenue) || "—"],
      ["活動規模", (ev.brief && ev.brief.scale) || "—"],
      ["主禮嘉賓", ev.guest || "—"],
      ["現場聯絡", (ev.brief && ev.brief.contact) || leadLabel || "—"]
    ].map(([k, v]) => wTableRow([
      { width: 2200, xml: wParagraph(k, { bold: true, color: "5E5D57", sz: 20 }) },
      { width: 6826, xml: wParagraph(v, { sz: 22 }) }
    ]));
    parts.push(wBorderlessTable([2200, 6826], factRows));

    const ops = ctx.composeBriefOperations(ev.brief);
    if (ops) {
      parts.push(wParagraph("運作及交接安排", { style: "Heading2" }));
      ops.split(/\n{2,}/).forEach((para) => {
        if (para.trim()) parts.push(wParagraph(para.trim(), { sz: 22 }));
      });
    }

    const mats = (ev.materials || []).filter((m) => m.title || m.url);
    if (mats.length) {
      parts.push(wParagraph("文件及外部連結", { style: "Heading2" }));
      mats.forEach((m) => {
        parts.push(wParagraph(`${m.title || "資料"}：${m.url || ""}`, { sz: 20, color: "5E5D57" }));
      });
    }

    return buildDocxBytes(parts.join("\n"));
  }

  function buildScriptDocx(ev, ctx) {
    const title = ctx.cleanEventTitle(ev);
    const mcs = getMcNamesForEvent(ev, ctx);
    const mcHeader = mcs.length ? `司儀：${mcs.map((m) => m.name).join("、")}` : (ev.dateStamp || "");
    const blocks = ctx.getScriptBlocks(ev);
    const roundsById = new Map((ev.awardRounds || []).map((r) => [r.id, r]));

    const rows = [];
    blocks.forEach((blk) => {
      const txt = String(blk.text || "").trim();
      const speaker = resolveSpeakerName(blk, ev, ctx);
      const speakerCol = speaker ? `${speaker}：` : "";
      if (blk.type === "stage") {
        if (txt) {
          rows.push(wTableRow([
            { width: 1500, xml: wParagraph("") },
            { width: 7526, gridSpan: 2, xml: wParagraph(`（${txt}）`, { style: "Caption", color: "7F7F7F", italic: true, sz: 18 }) }
          ]));
        }
        return;
      }
      if (blk.type === "round") {
        if (txt) {
          rows.push(wTableRow([
            { width: 1500, xml: wParagraph(speakerCol, { bold: true, sz: 22 }) },
            { width: 7526, gridSpan: 2, xml: wParagraph(txt, { sz: 22, keepNext: true }) }
          ]));
        }
        const round = roundsById.get(blk.roundId);
        const activeAwardees = round ? round.awardees.filter((a) => a.status !== "deferred") : [];
        activeAwardees.forEach((aw) => {
          const isAbsent = aw.status === "absent";
          const extra = aw.note === "需核讀音" ? "（kiu4）" : "";
          rows.push(wTableRow([
            { width: 1500, xml: wParagraph("") },
            { width: 1400, xml: wParagraph(aw.cls || "", { sz: 22, strike: isAbsent, color: isAbsent ? "999999" : "1A1A18" }) },
            { width: 6126, xml: wParagraph(`${aw.name || ""}${extra}`, { sz: 22, strike: isAbsent, color: isAbsent ? "999999" : "1A1A18" }) }
          ]));
        });
        return;
      }
      if (txt) {
        rows.push(wTableRow([
          { width: 1500, xml: wParagraph(speakerCol, { bold: true, sz: 22 }) },
          { width: 7526, gridSpan: 2, xml: wParagraph(txt, { sz: 22 }) }
        ]));
      }
    });

    const parts = [
      wParagraph(`${title} 司儀講稿`, { style: "Heading1" }),
      wParagraph(`${ev.dateStamp || ""}　${mcHeader}`, { style: "Heading3" }),
      rows.length ? wBorderlessTable([1500, 1400, 6126], rows) : wParagraph("（尚無講稿內容）", { color: "7F7F7F" }),
      wParagraph("{End of Script}", { align: "center", italic: true, spaceBefore: 360, sz: 24 })
    ];
    return buildDocxBytes(parts.join("\n"));
  }

  function buildAwardeesDocx(ev, ctx) {
    const title = ctx.cleanEventTitle(ev);
    const rounds = ev.awardRounds || [];
    const parts = [
      wParagraph(`${title} 得獎名單`, { style: "Heading1" }),
      wParagraph(`${ev.dateStamp || ""} ｜ ${ev.venue || ""}`, { style: "Heading3" })
    ];

    rounds.forEach((round) => {
      parts.push(wParagraph(round.title || "獎項", { style: "Heading2" }));
      const rows = [
        wTableRow([
          { width: 1400, fill: "F4F2EC", xml: wParagraph("班別", { bold: true, sz: 20 }) },
          { width: 2200, fill: "F4F2EC", xml: wParagraph("姓名", { bold: true, sz: 20 }) },
          { width: 4026, fill: "F4F2EC", xml: wParagraph("獎項／備註", { bold: true, sz: 20 }) },
          { width: 1400, fill: "F4F2EC", xml: wParagraph("狀態", { bold: true, sz: 20 }) }
        ])
      ];
      (round.awardees || []).forEach((aw) => {
        const statusText = aw.status === "arrived" ? "已到場" : (aw.status === "absent" ? "欠席" : (aw.status === "deferred" ? "延後頒發" : "未到"));
        const detail = [aw.award || aw.prize || aw.subject || "", aw.note || ""].filter(Boolean).join(" · ");
        rows.push(wTableRow([
          { width: 1400, xml: wParagraph(aw.cls || "", { sz: 20 }) },
          { width: 2200, xml: wParagraph(aw.name || "", { sz: 20 }) },
          { width: 4026, xml: wParagraph(detail || "—", { sz: 20, color: "5E5D57" }) },
          { width: 1400, xml: wParagraph(statusText, { sz: 20 }) }
        ]));
      });
      parts.push(wBorderlessTable([1400, 2200, 4026, 1400], rows));
    });

    return buildDocxBytes(parts.join("\n"));
  }

  function buildGuestsDocx(ev, ctx) {
    const title = ctx.cleanEventTitle(ev);
    const guests = ev.guests || [];
    const parts = [
      wParagraph(`${title} 嘉賓名單`, { style: "Heading1" }),
      wParagraph(`${ev.dateStamp || ""} ｜ ${ev.venue || ""}`, { style: "Heading3" })
    ];
    const rows = [
      wTableRow([
        { width: 2600, fill: "F4F2EC", xml: wParagraph("嘉賓姓名", { bold: true, sz: 20 }) },
        { width: 2800, fill: "F4F2EC", xml: wParagraph("職銜", { bold: true, sz: 20 }) },
        { width: 2226, fill: "F4F2EC", xml: wParagraph("角色", { bold: true, sz: 20 }) },
        { width: 1400, fill: "F4F2EC", xml: wParagraph("狀態", { bold: true, sz: 20 }) }
      ])
    ];
    guests.forEach((g) => {
      rows.push(wTableRow([
        { width: 2600, xml: wParagraph(g.name || "", { sz: 20 }) },
        { width: 2800, xml: wParagraph(g.title || "—", { sz: 20, color: "5E5D57" }) },
        { width: 2226, xml: wParagraph(g.role || "—", { sz: 20, color: "5E5D57" }) },
        { width: 1400, xml: wParagraph(g.arrived ? "已入座" : "未到", { sz: 20 }) }
      ]));
    });
    parts.push(wBorderlessTable([2600, 2800, 2226, 1400], rows));
    return buildDocxBytes(parts.join("\n"));
  }

  // ===== PRINT-READY HTML BUILDERS (MATCHING EVENT CENTRE 1.0 gen.js) =====

  function paginateCueCards(ev, ctx) {
    const blocks = ctx.getScriptBlocks(ev);
    const roundsById = new Map((ev.awardRounds || []).map((r) => [r.id, r]));
    const items = [];

    blocks.forEach((blk) => {
      const txt = String(blk.text || "").trim();
      const speaker = resolveSpeakerName(blk, ev, ctx);
      if (blk.type === "stage") {
        if (txt) items.push({ kind: "cue", text: txt, weight: Math.max(1, Math.ceil(txt.length / 24)) });
        return;
      }
      if (blk.type === "round") {
        if (txt) items.push({ kind: "line", mc: speaker, text: txt, weight: Math.max(2, Math.ceil(txt.length / 18)) });
        const round = roundsById.get(blk.roundId);
        const active = round ? round.awardees.filter((a) => a.status !== "deferred" && a.status !== "absent") : [];
        active.forEach((aw) => {
          items.push({ kind: "award", cls: aw.cls || "", name: aw.name || "", weight: 1 });
        });
        return;
      }
      if (txt) items.push({ kind: "line", mc: speaker, text: txt, weight: Math.max(2, Math.ceil(txt.length / 18)) });
    });

    const MAX_WEIGHT = 7;
    const cards = [];
    let current = [];
    let used = 0;

    items.forEach((it) => {
      if (current.length && used + it.weight > MAX_WEIGHT) {
        cards.push(current);
        current = [];
        used = 0;
      }
      current.push(it);
      used += it.weight;
    });
    if (current.length) cards.push(current);
    if (!cards.length) cards.push([{ kind: "cue", text: "（尚無講稿內容）" }]);
    return cards;
  }

  function buildCueCardsHtml(ev, ctx) {
    const title = ctx.cleanEventTitle(ev);
    const mcs = getMcNamesForEvent(ev, ctx);
    const heading = mcs.length ? `${ev.dateStamp || ""} · ${mcs.map((m) => m.name).join("、")}` : (ev.dateStamp || "");
    const contentCards = paginateCueCards(ev, ctx);
    const totalCards = contentCards.length;
    const allItems = [{ cover: true }].concat(contentCards.map((paras, idx) => ({ cover: false, paras, idx })));
    const sheetCount = Math.ceil(allItems.length / 5);

    const renderSingleCard = (item) => {
      if (!item) return `<div class="card-inner"></div>`;
      if (item.cover) {
        return `
          <div class="card-inner cover">
            <div class="cover-title">${htmlEsc(title)}</div>
            <div class="cover-sub">${htmlEsc(heading)}</div>
          </div>
        `;
      }
      const isLast = item.idx === totalCards - 1;
      let lastMc = "";
      return `
        <div class="card-inner">
          <div class="card-num">${item.idx + 1} / ${totalCards}</div>
          <div class="card-body">
            ${item.paras.map((p) => {
              if (p.kind === "cue") {
                return `<div class="card-cue">（${htmlEsc(p.text)}）</div>`;
              }
              if (p.kind === "award") {
                return `<div class="card-award"><span class="aw-cls">${htmlEsc(p.cls)}</span><span>${htmlEsc(p.name)}</span></div>`;
              }
              const showMc = p.mc && p.mc !== lastMc;
              if (p.mc) lastMc = p.mc;
              return `<div class="card-line"><span class="card-mc">${showMc ? htmlEsc(`${p.mc}：`) : ""}</span><span class="card-text">${htmlEsc(p.text)}</span></div>`;
            }).join("")}
          </div>
          ${isLast ? `<div class="card-end">{End of Script}</div>` : ""}
        </div>
      `;
    };

    const sheetsHtml = [];
    for (let s = 0; s < sheetCount; s++) {
      // Cut-and-stack ordering: slot j on sheet s holds index j * sheetCount + s (matches gen.js)
      const slotItems = [0, 1, 2, 3, 4].map((j) => allItems[j * sheetCount + s] || null);
      sheetsHtml.push(`
        <section class="a4-sheet">
          <div class="cut-mark cm-top cm-x0"></div>
          <div class="cut-mark cm-top cm-x1"></div>
          <div class="cut-mark cm-top cm-x2"></div>
          <div class="cut-mark cm-bot cm-x0"></div>
          <div class="cut-mark cm-bot cm-x1"></div>
          <div class="cut-mark cm-bot cm-x2"></div>
          <div class="sheet-grid">
            <div class="col-left">
              <div class="slot-flat">${renderSingleCard(slotItems[0])}</div>
              <div class="slot-flat">${renderSingleCard(slotItems[1])}</div>
              <div class="slot-flat">${renderSingleCard(slotItems[2])}</div>
            </div>
            <div class="col-right">
              <div class="slot-vert"><div class="rot-card">${renderSingleCard(slotItems[3])}</div></div>
              <div class="slot-vert"><div class="rot-card">${renderSingleCard(slotItems[4])}</div></div>
            </div>
          </div>
        </section>
      `);
    }

    return `<!doctype html>
<html lang="zh-Hant-HK">
<head>
<meta charset="utf-8">
<title>${htmlEsc(title)} — Cue Cards (3×5 in)</title>
<style>
  @page { size: A4 portrait; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #000; font-family: "Noto Serif TC", "Songti TC", Georgia, serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .a4-sheet { position: relative; width: 210mm; height: 297mm; page-break-after: always; overflow: hidden; }
  .a4-sheet:last-child { page-break-after: auto; }
  .sheet-grid { position: absolute; left: 3.4mm; top: 21.5mm; width: 203.2mm; height: 254mm; display: flex; }
  .col-left { width: 127mm; display: flex; flex-direction: column; }
  .col-right { width: 76.2mm; display: flex; flex-direction: column; }
  /* stroke-ok: print guillotine guide lines for 5x3 inch cue cards on A4 sheet */
  .slot-flat { width: 127mm; height: 76.2mm; border: 0.25pt solid #bfbfbf; position: relative; overflow: hidden; }
  /* stroke-ok: print guillotine guide lines for rotated 5x3 inch cue cards on A4 sheet */
  .slot-vert { width: 76.2mm; height: 127mm; border: 0.25pt solid #bfbfbf; position: relative; overflow: hidden; }
  .rot-card { position: absolute; left: 76.2mm; top: 0; width: 127mm; height: 76.2mm; transform-origin: top left; transform: rotate(90deg); }
  .card-inner { width: 127mm; height: 76.2mm; padding: 6.5mm 7.5mm; display: flex; flex-direction: column; font-size: 13.5pt; line-height: 1.48; }
  .card-inner.cover { justify-content: center; gap: 6pt; }
  .cover-title { font-size: 21pt; font-weight: 700; line-height: 1.25; }
  .cover-sub { font-size: 12.5pt; color: #444; }
  .card-num { text-align: right; font-size: 9pt; color: #7f7f7f; margin-bottom: 4pt; }
  .card-body { flex: 1; display: flex; flex-direction: column; gap: 4pt; overflow: hidden; }
  .card-line { display: grid; grid-template-columns: 20mm 1fr; gap: 2mm; }
  .card-mc { font-weight: 600; font-size: 12pt; }
  .card-cue { padding-left: 22mm; font-size: 9.5pt; color: #7f7f7f; font-style: italic; }
  .card-award { padding-left: 22mm; display: flex; gap: 6mm; font-size: 13pt; }
  .aw-cls { min-width: 11mm; font-variant-numeric: tabular-nums; }
  .card-end { text-align: center; font-style: italic; font-size: 12pt; margin-top: auto; }
  .cut-mark { position: absolute; width: 0.4pt; height: 6mm; background: #000; }
  .cm-top { top: 13mm; }
  .cm-bot { top: 278mm; }
  .cm-x0 { left: 3.4mm; }
  .cm-x1 { left: 130.4mm; }
  .cm-x2 { left: 206.6mm; }
</style>
</head>
<body>${sheetsHtml.join("")}</body>
</html>`;
  }

  function buildFullScriptPdfHtml(ev, ctx) {
    const title = ctx.cleanEventTitle(ev);
    const mcs = getMcNamesForEvent(ev, ctx);
    const heading = mcs.length ? `${ev.dateStamp || ""}　司儀：${mcs.map((m) => m.name).join("、")}` : (ev.dateStamp || "");
    const blocks = ctx.getScriptBlocks(ev);
    const roundsById = new Map((ev.awardRounds || []).map((r) => [r.id, r]));

    const rowsHtml = [];
    blocks.forEach((blk) => {
      const txt = String(blk.text || "").trim();
      const speaker = resolveSpeakerName(blk, ev, ctx);
      const speakerLabel = speaker ? `${speaker}：` : "";
      if (blk.type === "stage") {
        if (txt) {
          rowsHtml.push(`<tr><td class="col-mc"></td><td colspan="2" class="cue">（${htmlEsc(txt)}）</td></tr>`);
        }
        return;
      }
      if (blk.type === "round") {
        if (txt) {
          rowsHtml.push(`<tr><td class="col-mc">${htmlEsc(speakerLabel)}</td><td colspan="2" class="spoken">${htmlEsc(txt)}</td></tr>`);
        }
        const round = roundsById.get(blk.roundId);
        const active = round ? round.awardees.filter((a) => a.status !== "deferred") : [];
        active.forEach((aw) => {
          const isAbsent = aw.status === "absent";
          const extra = aw.note === "需核讀音" ? "（kiu4）" : "";
          rowsHtml.push(`<tr class="${isAbsent ? "omitted" : ""}"><td class="col-mc"></td><td class="col-cls">${htmlEsc(aw.cls || "")}</td><td class="spoken">${htmlEsc(`${aw.name || ""}${extra}`)}</td></tr>`);
        });
        return;
      }
      if (txt) {
        rowsHtml.push(`<tr><td class="col-mc">${htmlEsc(speakerLabel)}</td><td colspan="2" class="spoken">${htmlEsc(txt)}</td></tr>`);
      }
    });

    return `<!doctype html>
<html lang="zh-Hant-HK">
<head>
<meta charset="utf-8">
<title>${htmlEsc(title)} — Full Script (A4 PDF)</title>
<style>
  @page { size: A4 portrait; margin: 25.4mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #000; background: #fff; font-family: "Noto Serif TC", "Songti TC", Georgia, serif; font-size: 11pt; line-height: 1.6; }
  h1 { font-size: 22pt; font-weight: 700; margin: 0 0 6pt; }
  .sub { font-size: 12pt; color: #5e5d57; margin: 0 0 18pt; }
  table { width: 100%; border-collapse: collapse; }
  td { vertical-align: top; padding: 4pt 4pt 7pt 0; }
  .col-mc { width: 24mm; font-weight: 600; white-space: nowrap; }
  .col-cls { width: 18mm; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .cue { font-size: 8.5pt; color: #7f7f7f; font-style: italic; }
  .omitted td { color: #999; text-decoration: line-through; }
  .end { text-align: center; font-style: italic; font-size: 13pt; margin-top: 24pt; }
</style>
</head>
<body>
  <h1>${htmlEsc(title)}</h1>
  <div class="sub">${htmlEsc(heading)}</div>
  <table><tbody>${rowsHtml.join("")}</tbody></table>
  <div class="end">{End of Script}</div>
</body>
</html>`;
  }

  // ===== DOWNLOAD & PRINT TRIGGERS =====

  function downloadBytes(bytes, filename, mimeType = "application/octet-stream") {
    const arr = toUint8(bytes);
    const blob = new Blob([arr], { type: mimeType });
    if (typeof window !== "undefined" && window.CA_EXPORTS) {
      window.CA_EXPORTS._lastDownload = {
        filename,
        mimeType,
        size: arr.length,
        bytes: arr
      };
    }
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 4000);
    } catch {}
    return { filename, size: arr.length, bytes: arr };
  }

  function printHtmlDocument(html, kind = "print") {
    if (typeof window !== "undefined" && window.CA_EXPORTS) {
      window.CA_EXPORTS._lastPrint = { kind, html, length: html.length };
    }
    if (typeof document === "undefined") return;
    const prev = document.getElementById("ca-print-frame");
    if (prev) prev.remove();
    const frame = document.createElement("iframe");
    frame.id = "ca-print-frame";
    frame.setAttribute("aria-hidden", "true");
    frame.style.position = "fixed";
    frame.style.inset = "-9999px";
    frame.style.width = "1px";
    frame.style.height = "1px";
    frame.style.opacity = "0";
    frame.style.pointerEvents = "none";
    frame.srcdoc = html;
    document.body.appendChild(frame);
    frame.onload = () => {
      if (window.__CA_DISABLE_PRINT_DIALOG__) return;
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch {}
    };
  }

  // ===== HIGH-LEVEL EXPORT WORKFLOWS =====

  function buildEventZipEntries(ev, ctx, prefix = "") {
    const stamp = yymmddFromIso(ev.dateIso);
    const clean = safeFilename(ctx.cleanEventTitle(ev));
    const mods = ctx.getEventEnabledModules(ev);
    const entries = [];

    entries.push({
      name: `${prefix}${clean} ${stamp} 活動簡報.docx`,
      data: buildBriefDocx(ev, ctx)
    });
    entries.push({
      name: `${prefix}${clean} ${stamp} 當值名單.txt`,
      data: ctx.buildEclassRosterText(ev.id)
    });
    if (mods.script) {
      entries.push({
        name: `${prefix}${clean} ${stamp} 講稿.docx`,
        data: buildScriptDocx(ev, ctx)
      });
    }
    if (mods.awardees) {
      entries.push({
        name: `${prefix}${clean} ${stamp} 得獎名單.docx`,
        data: buildAwardeesDocx(ev, ctx)
      });
    }
    if (mods.guests) {
      entries.push({
        name: `${prefix}${clean} ${stamp} 嘉賓名單.docx`,
        data: buildGuestsDocx(ev, ctx)
      });
    }
    entries.push({
      name: `${prefix}${clean} ${stamp} 通知範本.txt`,
      data: ctx.buildEventNoticesText(ev)
    });
    return entries;
  }

  function exportEventZip(ev, ctx) {
    const stamp = yymmddFromIso(ev.dateIso);
    const clean = safeFilename(ctx.cleanEventTitle(ev));
    const filename = `${stamp} ${clean}.zip`;
    const entries = buildEventZipEntries(ev, ctx, "");
    const zipBytes = buildZipBytes(entries);
    return downloadBytes(zipBytes, filename, "application/zip");
  }

  function exportScriptDocx(ev, ctx) {
    const stamp = yymmddFromIso(ev.dateIso);
    const clean = safeFilename(ctx.cleanEventTitle(ev));
    const filename = `${clean} ${stamp} 講稿.docx`;
    return downloadBytes(
      buildScriptDocx(ev, ctx),
      filename,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
  }

  function exportScriptCueCards(ev, ctx) {
    const html = buildCueCardsHtml(ev, ctx);
    printHtmlDocument(html, "cue-cards");
    return html;
  }

  function exportScriptA4Pdf(ev, ctx) {
    const html = buildFullScriptPdfHtml(ev, ctx);
    printHtmlDocument(html, "full-script-a4");
    return html;
  }

  function exportAwardeesDocx(ev, ctx) {
    const stamp = yymmddFromIso(ev.dateIso);
    const clean = safeFilename(ctx.cleanEventTitle(ev));
    const filename = `${clean} ${stamp} 得獎名單.docx`;
    return downloadBytes(
      buildAwardeesDocx(ev, ctx),
      filename,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
  }

  function exportGuestsDocx(ev, ctx) {
    const stamp = yymmddFromIso(ev.dateIso);
    const clean = safeFilename(ctx.cleanEventTitle(ev));
    const filename = `${clean} ${stamp} 嘉賓名單.docx`;
    return downloadBytes(
      buildGuestsDocx(ev, ctx),
      filename,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
  }

  function csvCell(v) {
    return `"${String(v ?? "").replace(/"/g, '""')}"`;
  }

  function buildAttendanceCsvString(ctx, scopeTeamName = "") {
    const events = ctx.events.slice().sort((a, b) => String(a.dateIso || "").localeCompare(String(b.dateIso || "")));
    const members = scopeTeamName
      ? ctx.members.filter((m) => m.team === scopeTeamName)
      : ctx.members;

    const header = ["Code", "Class", "Name", "Team", "Role", ...events.map((ev) => `${ev.dateStamp || ev.dateIso} ${ctx.cleanEventTitle(ev)}`)];
    const statusMap = { attended: "Attended", off: "Leave", absent: "Absent", covering: "Covering", excluded: "Excluded" };

    const rows = [header];
    members.forEach((m) => {
      const cols = [m.id, m.cls, m.name, m.team, m.role];
      events.forEach((ev) => {
        let cell = "—";
        if (ev.dutyTeams) {
          ev.dutyTeams.forEach((dt) => {
            const hit = (dt.members || []).find((x) => x.id === m.id);
            if (hit) cell = hit.onDuty ? (statusMap[hit.status] || hit.status) : "Excluded";
          });
        } else if (ev.poolShifts) {
          const onShift = ev.poolShifts.some((s) => (s.claimedIds || []).includes(m.id));
          const onLeave = ev.poolShifts.some((s) => (s.leaveIds || []).includes(m.id));
          if (onShift) cell = "Attended";
          else if (onLeave) cell = "Leave";
        } else if (ev.dayShifts) {
          const onDay = ev.dayShifts.some((d) => (d.zones || []).some((z) => (z.claimedIds || []).includes(m.id)));
          if (onDay) cell = "Attended";
        }
        cols.push(cell);
      });
      rows.push(cols);
    });
    return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\n");
  }

  function exportAttendanceCsv(ctx, scopeTeamName = "") {
    const stamp = yymmddFromIso("");
    const suffix = scopeTeamName ? `_${safeFilename(scopeTeamName)}` : "";
    const filename = `CA_Attendance${suffix}_${stamp}.csv`;
    const csv = buildAttendanceCsvString(ctx, scopeTeamName);
    return downloadBytes(csv, filename, "text/csv;charset=utf-8");
  }

  function buildAnnualCsvString(ctx) {
    const kpi = ctx.computeKpis();
    const rows = [
      ["CA Event Centre 2.0", "26/27 Annual Progress"],
      ["Recognitions", kpi.praiseTotal, `${kpi.praisedEvents}/${kpi.totalEvents} events`],
      ["Campus Tour", `${kpi.tourPct}%`, `${kpi.tourCount}/${kpi.totalOp}`],
      ["Skills Logged", `${kpi.growthPct}%`, `${kpi.growthCount}/${kpi.totalOp}`],
      ["Officers Led", `${kpi.officersLed}/${kpi.officersTotal}`],
      [],
      ["ClassNo", "Class", "No", "Name", "Team", "Role", "AdminRole", "Events", "CampusTour", "SkillsLogged", "Recognitions"]
    ];
    ctx.members.forEach((m) => {
      const prCount = ctx.praises.filter((p) => p.nomineeId === m.id).length;
      rows.push([
        m.id,
        m.cls,
        m.no,
        m.name,
        m.team,
        m.role,
        m.adminRole,
        m.attendanceCount,
        m.campusTourDone ? "Yes" : "No",
        m.growthLogged ? "Yes" : "No",
        prCount
      ]);
    });
    return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\n");
  }

  function exportAnnualCsv(ctx) {
    const stamp = yymmddFromIso("");
    const filename = `CA_2627_Annual_${stamp}.csv`;
    return downloadBytes(buildAnnualCsvString(ctx), filename, "text/csv;charset=utf-8");
  }

  function exportAllTakeoutZip(ctx) {
    const stamp = yymmddFromIso("");
    const filename = `Event Centre ${stamp}.zip`;
    const entries = [
      { name: `Attendance ${stamp}.csv`, data: buildAttendanceCsvString(ctx, "") },
      { name: `Annual Progress ${stamp}.csv`, data: buildAnnualCsvString(ctx) },
      {
        name: `Debrief & Recognitions ${stamp}.txt`,
        data: [
          "=== Past Notes & Close-Out ===",
          ...ctx.issues.map((i) => `[${i.date}] ${i.eventName} (${i.category})\n  Keep: ${i.keep}\n  Fix: ${i.fix}`),
          "",
          "=== Peer Recognitions ===",
          ...ctx.praises.map((p) => `${p.nomineeId} ${p.nomineeName} — ${p.tag} (by ${p.byName || p.byId || "CA"})`)
        ].join("\n")
      }
    ];

    ctx.events.forEach((ev) => {
      const folder = `${yymmddFromIso(ev.dateIso)} ${safeFilename(ctx.cleanEventTitle(ev))}/`;
      entries.push(...buildEventZipEntries(ev, ctx, folder));
    });

    const zipBytes = buildZipBytes(entries);
    return downloadBytes(zipBytes, filename, "application/zip");
  }

  if (typeof window !== "undefined") {
    window.CA_EXPORTS = {
      buildZipBytes,
      buildZipBlob,
      buildDocxBytes,
      buildBriefDocx,
      buildScriptDocx,
      buildAwardeesDocx,
      buildGuestsDocx,
      buildCueCardsHtml,
      buildFullScriptPdfHtml,
      downloadBytes,
      printHtmlDocument,
      exportEventZip,
      exportScriptDocx,
      exportScriptCueCards,
      exportScriptA4Pdf,
      exportAwardeesDocx,
      exportGuestsDocx,
      exportAttendanceCsv,
      exportAnnualCsv,
      exportAllTakeoutZip,
      _lastDownload: null,
      _lastPrint: null
    };
  }
})();

// ETS TOEIC 2026 exam definitions, official answer keys, page/audio mappings, and score conversion

export const ETS_PARTS = [
  { id: 1, section: 'L', name: 'Part 1', title: 'Photographs', from: 1, to: 6, count: 6, options: ['A', 'B', 'C', 'D'] },
  { id: 2, section: 'L', name: 'Part 2', title: 'Question-Response', from: 7, to: 31, count: 25, options: ['A', 'B', 'C'] },
  { id: 3, section: 'L', name: 'Part 3', title: 'Conversations', from: 32, to: 70, count: 39, options: ['A', 'B', 'C', 'D'] },
  { id: 4, section: 'L', name: 'Part 4', title: 'Short Talks', from: 71, to: 100, count: 30, options: ['A', 'B', 'C', 'D'] },
  { id: 5, section: 'R', name: 'Part 5', title: 'Incomplete Sentences', from: 101, to: 130, count: 30, options: ['A', 'B', 'C', 'D'] },
  { id: 6, section: 'R', name: 'Part 6', title: 'Text Completion', from: 131, to: 146, count: 16, options: ['A', 'B', 'C', 'D'] },
  { id: 7, section: 'R', name: 'Part 7', title: 'Reading Comprehension', from: 147, to: 200, count: 54, options: ['A', 'B', 'C', 'D'] },
];

// Authentic ETS TOEIC raw (0..100) to scaled (5..495) conversion tables
// Listening hits 495 at 93 raw; floor is 5
const LC_SCALE = [
    5,   5,   5,   5,   5,   5,   5,  10,  15,  20,
   25,  30,  35,  40,  45,  50,  55,  60,  65,  70,
   75,  80,  85,  90,  95, 100, 105, 110, 115, 120,
  125, 135, 140, 145, 150, 155, 160, 165, 170, 180,
  185, 190, 195, 200, 210, 220, 225, 230, 235, 240,
  245, 250, 255, 260, 270, 275, 280, 285, 295, 300,
  305, 310, 315, 320, 325, 330, 335, 340, 345, 350,
  360, 365, 370, 375, 380, 390, 395, 400, 405, 410,
  420, 425, 430, 435, 440, 450, 455, 460, 470, 475,
  480, 485, 490, 495, 495, 495, 495, 495, 495, 495,
  495,
];

// Reading hits 495 at 97 raw; floor is 5
const RC_SCALE = [
    5,   5,   5,   5,   5,   5,   5,   5,   5,   5,
   10,  15,  20,  25,  30,  35,  40,  45,  50,  55,
   60,  65,  70,  75,  80,  90,  95, 100, 110, 115,
  120, 125, 130, 135, 140, 145, 150, 155, 160, 170,
  175, 180, 185, 195, 200, 205, 210, 220, 225, 230,
  235, 240, 250, 255, 260, 270, 275, 280, 285, 290,
  295, 300, 305, 310, 320, 325, 330, 335, 340, 345,
  350, 355, 360, 365, 370, 375, 380, 385, 390, 395,
  400, 405, 405, 410, 415, 420, 425, 430, 435, 445,
  450, 455, 465, 470, 480, 485, 490, 495, 495, 495,
  495,
];

export function calcEtsScore(lcCorrect, rcCorrect) {
  const lcIdx = Math.max(0, Math.min(100, Math.round(Number(lcCorrect) || 0)));
  const rcIdx = Math.max(0, Math.min(100, Math.round(Number(rcCorrect) || 0)));
  const lc = LC_SCALE[lcIdx];
  const rc = RC_SCALE[rcIdx];
  return { lc, rc, total: lc + rc };
}

function buildAnswers(lcStr, rcStr) {
  const clean = (lcStr + rcStr).replace(/\s+/g, '');
  const map = {};
  for (let i = 0; i < clean.length; i++) {
    map[String(i + 1)] = clean[i];
  }
  return map;
}

const pad2 = (n) => String(n).padStart(2, '0');

// Visible photograph in each original scan, ordered by question.
// Each row contains [left, top, width, height, scanWidth, scanHeight] in pixels.
// The viewport hides printed question numbers and adjacent photos in test mode.
const PART1_PHOTOS = {
  1: [[286, 14, 611, 837, 1078, 851], [150, 108, 925, 673, 1164, 830], [172, 31, 929, 667, 1209, 866], [117, 0, 928, 610, 1172, 802], [180, 37, 924, 668, 1231, 874], [167, 0, 924, 607, 1174, 842]],
  2: [[271, 13, 595, 808, 1199, 821], [78, 102, 903, 652, 1192, 764], [203, 11, 904, 649, 1184, 819], [149, 0, 903, 600, 1107, 805], [78, 52, 903, 650, 1012, 862], [106, 0, 901, 595, 1128, 765]],
  3: [[265, 18, 594, 810, 1160, 828], [134, 102, 901, 653, 1191, 776], [349, 15, 677, 803, 1231, 818], [185, 98, 902, 654, 1199, 765], [270, 53, 594, 807, 1233, 860], [78, 11, 900, 653, 1030, 679]],
  4: [[82, 69, 902, 650, 1200, 876], [57, 0, 900, 597, 1184, 769], [204, 10, 899, 648, 1243, 816], [129, 0, 901, 597, 1149, 757], [159, 30, 901, 651, 1070, 841], [197, 0, 594, 780, 1073, 824]],
  5: [[95, 71, 902, 647, 1181, 877], [10, 0, 901, 595, 1110, 816], [204, 32, 903, 647, 1239, 836], [217, 0, 902, 596, 1153, 754], [108, 18, 899, 649, 1212, 827], [10, 0, 899, 592, 991, 815]],
  6: [[135, 13, 900, 649, 1205, 824], [229, 0, 592, 779, 1107, 808], [364, 30, 593, 765, 1222, 835], [78, 45, 901, 654, 1097, 803], [121, 42, 898, 646, 1187, 844], [177, 0, 897, 599, 1202, 807]],
  7: [[77, 13, 900, 649, 1186, 824], [112, 0, 899, 592, 1097, 798], [193, 13, 902, 649, 1195, 825], [141, 0, 902, 597, 1137, 802], [169, 45, 899, 648, 1223, 853], [63, 0, 898, 596, 1124, 741]],
  8: [[78, 12, 904, 636, 1028, 823], [137, 0, 903, 597, 1187, 791], [310, 67, 597, 808, 1111, 875], [73, 80, 904, 658, 1040, 812], [256, 11, 597, 803, 1189, 814], [79, 48, 901, 655, 1121, 713]],
  9: [[271, 61, 599, 804, 907, 865], [79, 110, 902, 636, 1028, 756], [219, 12, 904, 651, 1159, 816], [10, 0, 903, 601, 1010, 718], [79, 12, 904, 655, 995, 816], [147, 0, 902, 604, 1095, 769]],
  10: [[235, 12, 600, 813, 1174, 825], [79, 70, 907, 655, 1202, 743], [339, 12, 601, 814, 1156, 826], [113, 36, 909, 656, 1158, 720], [160, 58, 905, 648, 1076, 863], [10, 0, 904, 597, 1101, 805]],
};

function buildPart1Pages(audioPrefix, imgDir, num) {
  const pages = [];
  for (let q = 1; q <= 6; q++) {
    const code = pad2(q);
    pages.push({
      id: `p1-q${code}`,
      part: 1,
      layout: 'photo',
      photoBounds: PART1_PHOTOS[num]?.[q - 1],
      label: `Part 1 · Q${q}`,
      images: [`${imgDir}/p1_q${code}.webp`],
      groups: [{ qFrom: q, qTo: q, audio: `${audioPrefix}-${code}.mp3` }],
    });
  }
  return pages;
}

function buildPart2Pages(audioPrefix) {
  const pages = [];
  for (let q = 7; q <= 31; q++) {
    const code = pad2(q);
    pages.push({
      id: `p2-q${code}`,
      part: 2,
      layout: 'audio-only',
      label: `Part 2 · Q${q}`,
      images: [],
      groups: [{ qFrom: q, qTo: q, audio: `${audioPrefix}-${code}.mp3` }],
    });
  }
  return pages;
}

function buildGroupedAudioPages(part, idPrefix, audioPrefix, imgDir, items) {
  return items.map(([qFrom, qTo, imgFile], idx) => ({
    id: `${idPrefix}${pad2(idx + 1)}`,
    part,
    label: `Part ${part} · Q${qFrom}–${qTo}`,
    images: [`${imgDir}/${imgFile}`],
    groups: [{ qFrom, qTo, audio: `${audioPrefix}-${pad2(qFrom)}-${pad2(qTo)}.mp3` }],
  }));
}

function buildPart5Pages(imgDir, ranges) {
  const pages = [];
  for (const [from, to, imgFile] of ranges) {
    for (let q = from; q <= to; q++) {
      pages.push({
        id: `p5-q${q}`,
        part: 5,
        label: `Part 5 · Q${q}`,
        images: [`${imgDir}/${imgFile}`],
        groups: [{ qFrom: q, qTo: q, audio: null }],
      });
    }
  }
  return pages;
}

const TEST_ANSWER_STRINGS = {
  1: {
    lc: 'BDCAA CBCBA BBCCA BBABC ACAAA BBACC CBDBC ADADA CDBCC AADCC BACAB BACAC BCCDD ACBAC BCABD ABDAD ABDAD ABCDB CBADA CDDCA',
    rc: 'BAABB CCDAA CCACC DADCB DCBCA ADDDB DCABD CBAAC BDCCB ACDBC DCBCD CBDBC CDBBB ABBBB ADABC ADCDC DDACB BABAD DBBAA BADCA',
  },
  2: {
    lc: 'BDBACAABCACCAABCABCCBCAABBBABCCDDABBDCDBACAADABDCCBBCACDCDADCBCAABADADBDCADBCCDACCBDAADBBCABDDABCCAD',
    rc: 'CADBADDCAACDCDBCACDCABACBDDCBADBADAADDBCDABDBBDCBCABCCABBCBBDBDDBABCBDBCACBACADBDBCDACCADDACDCBBACCD',
  },
  3: {
    lc: 'DADBCAABBBAACCCBCBCCCBCABBAACCCBCBCADBDCBBDCADDBBCDCBCDDACBCDACDCACAACBCDACBCDABDABDDBABBCACCACBCABC',
    rc: 'BABCDBABACBCBBDADDAABCDABACCCAADABBBACBDCABCDCDCBDCDACADCCDABDBACCACDCDADBDCBADBBCBADABCDCBDABBABCDD',
  },
  4: {
    lc: 'CDABABCCCBCAABCAABACBABCBAAABCBCACDCABDACACBAABCABDCDCACDDBDCBABCBDCABBDAADBDABCCBDAACBBDCCACDDADCBD',
    rc: 'DBBCBABABCBABACDAABACDDACDCCADCDDACADBACDBBACDADBDADBDBBCBDCABCCDCBABBDABDACDDCABADCBBABCBCBBADADCBA',
  },
  5: {
    lc: 'CBADBBBBBCBCCBBCCABBCCCCBBACCBADBBBACCADBDCCABDCBDACCDBDCCABCBADADBBADABADABADBABACABDCCCDADCAACBDAA',
    rc: 'CABBDACAACBCCBBDCCCACDCDBBBBCDAACCDCBCCAADACABCCADBDDACDDCABCDBDDBDACDBDACBCBCDBACDBCADCABADCCDBBDDC',
  },
  6: {
    lc: 'CADBDCAACCBCBBABACCCBACCBBACCBBCDCABCDABCBBBACBACADCABBCBCADCBDBACDDCABBCAACDABBACCDBCACBDCBABBDBACB',
    rc: 'CABBDADABDCACDADBCBDBBAADDBCCDCADBDACAACBAACBABDBDABDDAACABBCDDCBDADCCBBCDDBACDADDCBCBCACBBDACBBDCAC',
  },
  7: {
    lc: 'BAACADBBABCBBCABABCBCCBBBCBCBABBAABCDAACABDCCDCBADBCCDBCDBACDABDADBABCBCABADCDDABACBAAACBDACBDDBBABC',
    rc: 'ABBADDABABADCDBACDCCDBAABCDDABCADBBACBDBBCBDACABABBABACDBBCACCBBDCBCCCDABDDBDCCACDCBABCCDDCABDBADCAD',
  },
  8: {
    lc: 'DBADCACBCACBCAABAACBAAACBABBCCCABAADABDACABBDCBADDBAAACADCACDBBCDCDBDCDBCDABBBDBBDADDCABBACABCDCACCA',
    rc: 'BABACBBCDACBDBDBACCDADCACCDABBBADACBDADBCBBADACBADCBBCCACCABABDDBCACDADAADCDBACABACCDDBCCBABCBDDABCD',
  },
  9: {
    lc: 'DACBCCCABBBCABBAABCACCBBCBBACAACABDCBADACCBACDBACCBDCBCDCAABBADCCADBBDDBAACBCABBCDBADCDBABCCCBDCBBAD',
    rc: 'ABBCAACABDCACBDACBDDDBCCABBBDABDACDBABCDADDCAADADBCDBDABBDCBACDCBCDCABCABCDDDABCCADCBBACDBCDCABACACB',
  },
  10: {
    lc: 'DCCDBBAABBBBBCACBAAABCCCBABAACCACBCBBBDCDBACABDCDACDCBDADDACBBAADCBACBCBACADBCABDCADBDABADBABCDBAABB',
    rc: 'ADBADBABDBBABDCBCABACDBDAADDCBDCBADBCBCABDCDBDDBBDADBCACDCBDBDACDABADBCCBACBABCCBACDCACDDBBBCDABABCB',
  },
};

// Per-test Part 7 Single Passage question-range overrides where ETS splits differ from Test 01
const PART7_RANGE_OVERRIDES = {
  2: { 'p7-4': [153, 155], 'p7-5': [156, 157] },
  4: { 'p7-2': [149, 151], 'p7-3': [152, 153], 'p7-4': [154, 156], 'p7-5': [157, 158], 'p7-6': [159, 161], 'p7-7': [162, 163] },
  5: { 'p7-7': [161, 164], 'p7-8': [165, 167] },
  6: { 'p7-2': [149, 151], 'p7-3': [152, 153], 'p7-4': [154, 157], 'p7-5': [158, 159], 'p7-6': [160, 161], 'p7-7': [162, 164], 'p7-8': [165, 168], 'p7-9': [169, 171] },
  9: { 'p7-4': [153, 155], 'p7-5': [156, 158], 'p7-6': [159, 160], 'p7-7': [161, 164], 'p7-8': [165, 168], 'p7-9': [169, 171] },
};

const DIGITIZED_TESTS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

function buildTestPages(num) {
  const code = pad2(num);
  const audioPrefix = `audio/ets2026/t${code}/E26-T${code}`;
  const imgDir = `img/ets2026/t${code}`;
  const ov = PART7_RANGE_OVERRIDES[num] || {};
  const p7Single = (id, defFrom, defTo, imgs) => {
    const [qFrom, qTo] = ov[id] || [defFrom, defTo];
    return { id, part: 7, label: `Part 7 · Q${qFrom}–${qTo}`, images: imgs.map(f => `${imgDir}/${f}`), groups: [{ qFrom, qTo, audio: null }] };
  };
  return [
    // Part 1 (6 tabs, 1 question & 1 cropped photo per tab)
    ...buildPart1Pages(audioPrefix, imgDir, num),

    // Part 2 (25 tabs, 1 question per tab)
    ...buildPart2Pages(audioPrefix),

    // Part 3 (13 tabs, 1 conversation / 3 questions per tab)
    ...buildGroupedAudioPages(3, 'p3-g', audioPrefix, imgDir, [
      [32, 34, 'l_p07.webp'],
      [35, 37, 'l_p07.webp'],
      [38, 40, 'l_p07.webp'],
      [41, 43, 'l_p07.webp'],
      [44, 46, 'l_p08.webp'],
      [47, 49, 'l_p08.webp'],
      [50, 52, 'l_p08.webp'],
      [53, 55, 'l_p08.webp'],
      [56, 58, 'l_p09.webp'],
      [59, 61, 'l_p09.webp'],
      [62, 64, 'l_p09.webp'],
      [65, 67, 'l_p10.webp'],
      [68, 70, 'l_p10.webp'],
    ]),

    // Part 4 (10 tabs, 1 short talk / 3 questions per tab)
    ...buildGroupedAudioPages(4, 'p4-g', audioPrefix, imgDir, [
      [71, 73, 'l_p11.webp'],
      [74, 76, 'l_p11.webp'],
      [77, 79, 'l_p11.webp'],
      [80, 82, 'l_p11.webp'],
      [83, 85, 'l_p12.webp'],
      [86, 88, 'l_p12.webp'],
      [89, 91, 'l_p12.webp'],
      [92, 94, 'l_p12.webp'],
      [95, 97, 'l_p13.webp'],
      [98, 100, 'l_p13.webp'],
    ]),

    // Part 5 (30 tabs, 1 question per tab)
    ...buildPart5Pages(imgDir, [
      [101, 108, 'r_p02.webp'],
      [109, 120, 'r_p03.webp'],
      [121, 130, 'r_p04.webp'],
    ]),

    // Part 6 (4 tabs, 1 passage / 4 questions per tab)
    { id: 'p6-1', part: 6, label: 'Part 6 · Q131–134', images: [`${imgDir}/r_p05.webp`], groups: [{ qFrom: 131, qTo: 134, audio: null }] },
    { id: 'p6-2', part: 6, label: 'Part 6 · Q135–138', images: [`${imgDir}/r_p06.webp`], groups: [{ qFrom: 135, qTo: 138, audio: null }] },
    { id: 'p6-3', part: 6, label: 'Part 6 · Q139–142', images: [`${imgDir}/r_p07.webp`], groups: [{ qFrom: 139, qTo: 142, audio: null }] },
    { id: 'p6-4', part: 6, label: 'Part 6 · Q143–146', images: [`${imgDir}/r_p08.webp`], groups: [{ qFrom: 143, qTo: 146, audio: null }] },

    // Part 7 (15 tabs, 1 passage set per tab)
    p7Single('p7-1', 147, 148, ['r_p09.webp']),
    p7Single('p7-2', 149, 150, ['r_p10.webp']),
    p7Single('p7-3', 151, 152, ['r_p11.webp']),
    p7Single('p7-4', 153, 154, ['r_p12.webp']),
    p7Single('p7-5', 155, 157, ['r_p13.webp']),
    p7Single('p7-6', 158, 160, ['r_p14.webp']),
    p7Single('p7-7', 161, 163, ['r_p15.webp']),
    p7Single('p7-8', 164, 167, ['r_p16.webp']),
    p7Single('p7-9', 168, 171, ['r_p17.webp']),
    p7Single('p7-10', 172, 175, ['r_p18.webp', 'r_p19.webp']),
    { id: 'p7-11', part: 7, label: 'Part 7 · Q176–180 (Double Passage)', images: [`${imgDir}/r_p20.webp`, `${imgDir}/r_p21.webp`], groups: [{ qFrom: 176, qTo: 180, audio: null }] },
    { id: 'p7-12', part: 7, label: 'Part 7 · Q181–185 (Double Passage)', images: [`${imgDir}/r_p22.webp`, `${imgDir}/r_p23.webp`], groups: [{ qFrom: 181, qTo: 185, audio: null }] },
    { id: 'p7-13', part: 7, label: 'Part 7 · Q186–190 (Triple Passage)', images: [`${imgDir}/r_p24.webp`, `${imgDir}/r_p25.webp`], groups: [{ qFrom: 186, qTo: 190, audio: null }] },
    { id: 'p7-14', part: 7, label: 'Part 7 · Q191–195 (Triple Passage)', images: [`${imgDir}/r_p26.webp`, `${imgDir}/r_p27.webp`], groups: [{ qFrom: 191, qTo: 195, audio: null }] },
    { id: 'p7-15', part: 7, label: 'Part 7 · Q196–200 (Triple Passage)', images: [`${imgDir}/r_p28.webp`, `${imgDir}/r_p29.webp`], groups: [{ qFrom: 196, qTo: 200, audio: null }] },
  ];
}

export const ETS_PART_DIRECTIONS = {
  1: 'For each photograph, you will hear four short statements played once. Choose the statement (A), (B), (C), or (D) that best matches what is shown in the image.',
  2: 'You will hear a question or statement followed by three responses, played once. Choose the most appropriate response: (A), (B), or (C).',
  3: 'You will hear short conversations between two or more speakers, played once. Answer three questions about each conversation by choosing (A), (B), (C), or (D).',
  4: 'You will hear short talks given by a single speaker, played once. Answer three questions about each talk by choosing (A), (B), (C), or (D).',
  5: 'Each sentence has one missing word or phrase. Choose the option (A), (B), (C), or (D) that best completes the sentence.',
  6: 'Read each passage with four numbered blanks. For each blank, choose the word, phrase, or sentence (A), (B), (C), or (D) that best fits the context.',
  7: 'Read the single, double, and triple passages carefully. Answer each comprehension question by choosing the best option (A), (B), (C), or (D).',
};

const contentCache = new Map();

export async function loadTestContent(test) {
  if (!test || !test.contentModule) return null;
  if (contentCache.has(test.id)) return contentCache.get(test.id);
  try {
    const mod = await import(test.contentModule);
    const content = (mod && mod.TEST_CONTENT) || null;
    contentCache.set(test.id, content);
    return content;
  } catch {
    return null;
  }
}

export const ETS_TESTS = Array.from({ length: 10 }, (_, i) => {
  const num = i + 1;
  const code = pad2(num);
  const ans = TEST_ANSWER_STRINGS[num];
  return {
    id: `ets2026-t${code}`,
    num,
    title: `ETS 2026 — Test ${code}`,
    year: 2026,
    status: 'ready',
    digitized: DIGITIZED_TESTS.has(num),
    contentModule: DIGITIZED_TESTS.has(num) ? `./ets-data-t${code}.js?v=66` : null,
    questionsCount: 200,
    durationMin: 120,
    answers: buildAnswers(ans.lc, ans.rc),
    pages: buildTestPages(num),
  };
});

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ASSETS_DIR = path.join(ROOT, "assets");

const USERNAME = process.env.GITHUB_USERNAME || "DrelezTM";
const TOKEN = process.env.GITHUB_TOKEN || "";
const TIMEZONE = "Asia/Jakarta";
const DISPLAY_NAME = "Yazid Yusuf";
const HANDLE = "@DrelezTM";
const WEBSITE = "https://www.yazidyusuf.my.id/";
const FALLBACK_LOCATION = "Bekasi, West Java, Indonesia";

const CONTRIB_PALETTE = ["#2A2A2D", "#5C5100", "#968400", "#CFB500", "#FEDC00"];
const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

// Official GitHub Linguist colors (fallback for REST mode; GraphQL returns colors directly)
const LANG_COLORS = {
  JavaScript: "#F1E05A",
  PHP: "#4F5D95",
  HTML: "#E34C26",
  Blade: "#F7523F",
  TypeScript: "#3178C6",
  EJS: "#A91E50",
  CSS: "#7C5CBF",
  SCSS: "#C6538C",
  Java: "#B07219",
  Python: "#3572A5",
  "C++": "#F34B7D",
  C: "#555555",
  "C#": "#178600",
  Go: "#00ADD8",
  Rust: "#DEA584",
  Vue: "#41B883",
  Svelte: "#FF3E00",
  Shell: "#89E051",
  Dockerfile: "#384D54",
  Dart: "#00B4AB",
  Kotlin: "#A97BFF",
  Swift: "#F05138",
  Ruby: "#701516",
  Lua: "#000080",
};

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getTodayInTimezone(tz) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function formatShortDate(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(dt);
}

function formatLongDate(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(dt);
}

function formatMonthShort(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
  }).format(dt);
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      "User-Agent": "DrelezTM-README-Updater",
      Accept: "application/json",
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} for ${url}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function graphql(query, variables = {}) {
  const data = await fetchJson("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, variables }),
  });
  if (data.errors?.length) {
    throw new Error(`GraphQL error: ${data.errors.map((e) => e.message).join("; ")}`);
  }
  return data.data;
}

async function fetchDataViaGraphQL(todayStr) {
  console.log("Fetching GitHub data via official GraphQL API...");
  const baseData = await graphql(
    `
    query($login: String!) {
      user(login: $login) {
        name
        location
        createdAt
        followers { totalCount }
        following { totalCount }
        publicRepos: repositories(ownerAffiliations: OWNER, privacy: PUBLIC) {
          totalCount
        }
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                contributionLevel
              }
            }
          }
        }
      }
    }
    `,
    { login: USERNAME }
  );

  const user = baseData.user;
  const createdYmd = user.createdAt.slice(0, 10);
  const startYear = Number(createdYmd.slice(0, 4));
  const currentYear = Number(todayStr.slice(0, 4));

  // Paginate owned non-fork public repositories for stars + language breakdown
  let totalStars = 0;
  const langMap = new Map();
  let cursor = null;
  let hasNext = true;

  while (hasNext) {
    const repoData = await graphql(
      `
      query($login: String!, $cursor: String) {
        user(login: $login) {
          repositories(
            first: 100
            after: $cursor
            ownerAffiliations: OWNER
            isFork: false
            privacy: PUBLIC
          ) {
            pageInfo { hasNextPage endCursor }
            nodes {
              stargazerCount
              languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
                edges {
                  size
                  node { name color }
                }
              }
            }
          }
        }
      }
      `,
      { login: USERNAME, cursor }
    );
    const conn = repoData.user.repositories;
    for (const repo of conn.nodes) {
      totalStars += repo.stargazerCount;
      for (const edge of repo.languages.edges) {
        const name = edge.node.name;
        const prev = langMap.get(name) || { bytes: 0, color: edge.node.color || LANG_COLORS[name] || "#8E8E93" };
        // Brighten CSS slightly on dark background if it's default dark purple
        if (name === "CSS" && prev.color?.toLowerCase() === "#663399") {
          prev.color = "#7C5CBF";
        }
        prev.bytes += edge.size;
        langMap.set(name, prev);
      }
    }
    hasNext = conn.pageInfo.hasNextPage;
    cursor = conn.pageInfo.endCursor;
  }

  // Fetch all yearly contribution calendars in one batched GraphQL query
  const yearFields = [];
  for (let y = startYear; y <= currentYear; y++) {
    yearFields.push(
      `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") {
        contributionCalendar {
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }`
    );
  }
  const yearlyData = await graphql(
    `query($login: String!) { user(login: $login) { ${yearFields.join("\n")} } }`,
    { login: USERNAME }
  );

  const allDaysMap = new Map();
  for (let y = startYear; y <= currentYear; y++) {
    const cal = yearlyData.user[`y${y}`].contributionCalendar;
    for (const w of cal.weeks) {
      for (const d of w.contributionDays) {
        allDaysMap.set(d.date, {
          date: d.date,
          count: d.contributionCount,
          level: LEVEL_MAP[d.contributionLevel] ?? 0,
        });
      }
    }
  }

  const lastYearCalendar = user.contributionsCollection.contributionCalendar;
  const lastYearWeeks = lastYearCalendar.weeks.map((w) =>
    w.contributionDays.map((d) => ({
      date: d.date,
      count: d.contributionCount,
      level: LEVEL_MAP[d.contributionLevel] ?? 0,
    }))
  );

  return {
    profile: {
      name: user.name || DISPLAY_NAME,
      handle: HANDLE,
      repos: user.publicRepos.totalCount,
      stars: totalStars,
      followers: user.followers.totalCount,
      following: user.following.totalCount,
      location: user.location || FALLBACK_LOCATION,
      createdYmd,
      website: WEBSITE,
    },
    allDays: [...allDaysMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
    lastYearWeeks,
    lastYearTotal: lastYearCalendar.totalContributions,
    languages: [...langMap.entries()]
      .map(([name, info]) => ({ name, bytes: info.bytes, color: info.color }))
      .sort((a, b) => b.bytes - a.bytes),
  };
}

async function fetchDataViaPublicREST(todayStr) {
  console.log("No GITHUB_TOKEN found; fetching via public REST + contributions API...");
  const [user, repos, contribResp] = await Promise.all([
    fetchJson(`https://api.github.com/users/${USERNAME}`),
    fetchJson(`https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`),
    fetchJson(`https://github-contributions-api.jogruber.de/v4/${USERNAME}`),
  ]);

  let totalStars = 0;
  const langMap = new Map();
  const nonForks = repos.filter((r) => !r.fork);
  for (const r of repos) {
    totalStars += r.stargazers_count || 0;
  }

  for (const repo of nonForks) {
    const langs = await fetchJson(repo.languages_url);
    for (const [name, bytes] of Object.entries(langs)) {
      const prev = langMap.get(name) || { bytes: 0, color: LANG_COLORS[name] || "#8E8E93" };
      prev.bytes += Number(bytes);
      langMap.set(name, prev);
    }
  }

  const allDays = contribResp.contributions
    .map((d) => ({ date: d.date, count: Number(d.count), level: Number(d.level) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Build rolling last-year weeks (53 weeks ending on todayStr)
  const [ty, tm, td] = todayStr.split("-").map(Number);
  const endDt = new Date(Date.UTC(ty, tm - 1, td));
  const startDt = new Date(endDt);
  startDt.setUTCDate(startDt.getUTCDate() - 364);
  // Align start back to Sunday so columns match GitHub's Sunday-Saturday weeks
  startDt.setUTCDate(startDt.getUTCDate() - startDt.getUTCDay());

  const dayLookup = new Map(allDays.map((d) => [d.date, d]));
  const lastYearWeeks = [];
  let lastYearTotal = 0;
  let curWeek = [];
  for (let d = new Date(startDt); d <= endDt; d.setUTCDate(d.getUTCDate() + 1)) {
    const ymd = d.toISOString().slice(0, 10);
    const entry = dayLookup.get(ymd) || { date: ymd, count: 0, level: 0 };
    if (d.getUTCDay() === 0 && curWeek.length > 0) {
      lastYearWeeks.push(curWeek);
      curWeek = [];
    }
    curWeek.push(entry);
    lastYearTotal += entry.count;
  }
  if (curWeek.length > 0) lastYearWeeks.push(curWeek);

  return {
    profile: {
      name: user.name || DISPLAY_NAME,
      handle: HANDLE,
      repos: user.public_repos,
      stars: totalStars,
      followers: user.followers,
      following: user.following,
      location: user.location || FALLBACK_LOCATION,
      createdYmd: user.created_at.slice(0, 10),
      website: WEBSITE,
    },
    allDays,
    lastYearWeeks,
    lastYearTotal,
    languages: [...langMap.entries()]
      .map(([name, info]) => ({ name, bytes: info.bytes, color: info.color }))
      .sort((a, b) => b.bytes - a.bytes),
  };
}

function computeStats(allDays, createdYmd, todayStr) {
  const validDays = allDays.filter((d) => d.date >= createdYmd && d.date <= todayStr);
  const totalContributions = validDays.reduce((sum, d) => sum + d.count, 0);

  // Longest streak
  let longest = 0;
  let longestStart = "";
  let longestEnd = "";
  let cur = 0;
  let curStart = "";
  for (const d of validDays) {
    if (d.count > 0) {
      if (cur === 0) curStart = d.date;
      cur++;
      if (cur > longest) {
        longest = cur;
        longestStart = curStart;
        longestEnd = d.date;
      }
    } else {
      cur = 0;
    }
  }

  // Current streak (if today is 0, allow streak ending yesterday to remain alive until day ends)
  let currentStreak = 0;
  const rev = [...validDays].reverse();
  let startIdx = 0;
  if (rev.length >= 2 && rev[0].count === 0 && rev[1].count > 0) {
    startIdx = 1;
  }
  for (let i = startIdx; i < rev.length; i++) {
    if (rev[i].count > 0) currentStreak++;
    else break;
  }

  return { totalContributions, currentStreak, longest, longestStart, longestEnd };
}

function updateProfileSvg(profile) {
  const filePath = path.join(ASSETS_DIR, "profile.svg");
  let svg = fs.readFileSync(filePath, "utf8");

  const replacements = [
    ["Subject", profile.name],
    ["Handle", profile.handle],
    ["Repositories", String(profile.repos)],
    ["Stars", String(profile.stars)],
    ["Followers", String(profile.followers)],
    ["Following", String(profile.following)],
    ["Location", profile.location],
    ["Registered", formatLongDate(profile.createdYmd)],
    ["Website", profile.website],
  ];

  for (const [label, value] of replacements) {
    const re = new RegExp(
      `(<tspan fill="#FEDC00" font-weight="600">${label}</tspan><tspan fill="#F5F5F7">):[^<]*(</tspan>)`
    );
    svg = svg.replace(re, `$1: ${escapeXml(value)}$2`);
  }

  fs.writeFileSync(filePath, svg, "utf8");
}

function updateTotalContribSvg(stats, createdYmd) {
  const filePath = path.join(ASSETS_DIR, "about.svg");
  const totalFormatted = stats.totalContributions.toLocaleString("en-US");
  const dateRange = `${formatShortDate(createdYmd)} - Present`;

  const svg = `<svg width="337" height="316" viewBox="0 0 337 316" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="windowClip">
      <rect x="0" y="0" width="326" height="316" rx="10" />
    </clipPath>
    <clipPath id="cmdClip">
      <rect x="0" y="60" width="164" height="32">
        <animate attributeName="width" values="164;175;186;197;208;219;230;241;290" dur="0.55s" begin="0.15s" calcMode="discrete" fill="freeze" />
      </rect>
    </clipPath>
  </defs>

  <!-- Window Body -->
  <rect x="0" y="0" width="326" height="316" rx="10" fill="#1E1E1E" />

  <!-- Clipped Title Bar & Divider -->
  <g clip-path="url(#windowClip)">
    <rect x="0" y="0" width="326" height="44" fill="#FFFFFF" />
    <line x1="0" y1="44" x2="326" y2="44" stroke="#D1D1D6" stroke-width="1" />
  </g>

  <!-- Hairline Window Border -->
  <rect x="0.5" y="0.5" width="325" height="315" rx="9.5" fill="none" stroke="#4A4A4D" stroke-width="1" />

  <!-- macOS Traffic Lights -->
  <circle cx="24" cy="22" r="7" fill="#FF5F57" stroke="#E0443E" stroke-width="0.5" />
  <circle cx="46" cy="22" r="7" fill="#FEBC2E" stroke="#D89E24" stroke-width="0.5" />
  <circle cx="68" cy="22" r="7" fill="#28C840" stroke="#1AAB29" stroke-width="0.5" />

  <!-- Window Title -->
  <text x="163" y="27" fill="#333333" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif" font-size="15" font-weight="600" text-anchor="middle">dreleztm@github.com</text>

  <!-- Prompt Top (typing command) -->
  <text x="24" y="82" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" clip-path="url(#cmdClip)">
    <tspan font-weight="bold">dreleztm ~ % </tspan><tspan>contribs</tspan>
  </text>

  <!-- Hero Total Contributions (line-by-line) -->
  <text x="163" y="156" fill="#FEDC00" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="48" font-weight="bold" text-anchor="middle" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="0.8s" fill="freeze" />
    ${escapeXml(totalFormatted)}
  </text>
  <text x="163" y="188" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="16" font-weight="600" text-anchor="middle" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="0.95s" fill="freeze" />
    Total Contributions
  </text>

  <!-- Divider -->
  <line x1="28" y1="212" x2="298" y2="212" stroke="#3A3A3C" stroke-width="1" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.1s" fill="freeze" />
  </line>

  <!-- Date Range -->
  <text x="163" y="242" fill="#8E8E93" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="15" text-anchor="middle" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.25s" fill="freeze" />
    ${escapeXml(dateRange)}
  </text>

  <!-- Prompt Bottom -->
  <text x="24" y="286" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.45s" fill="freeze" />
    <tspan font-weight="bold">dreleztm ~ %</tspan><tspan fill="#FEDC00" dx="14" dy="-0.5">█<animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite" /></tspan>
  </text>
</svg>
`;
  fs.writeFileSync(filePath, svg, "utf8");
}

function updateCurrentStreakSvg(stats, todayStr) {
  const filePath = path.join(ASSETS_DIR, "stack.svg");
  const todayLabel = formatShortDate(todayStr);

  const svg = `<svg width="336" height="316" viewBox="0 0 336 316" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="windowClip">
      <rect x="0" y="0" width="326" height="316" rx="10" />
    </clipPath>
    <clipPath id="cmdClip">
      <rect x="0" y="60" width="164" height="32">
        <animate attributeName="width" values="164;175;186;197;208;219;230;241;252;263;274;320" dur="0.65s" begin="0.15s" calcMode="discrete" fill="freeze" />
      </rect>
    </clipPath>
  </defs>

  <g transform="translate(5, 0)">
  <!-- Window Body -->
  <rect x="0" y="0" width="326" height="316" rx="10" fill="#1E1E1E" />

  <!-- Clipped Title Bar & Divider -->
  <g clip-path="url(#windowClip)">
    <rect x="0" y="0" width="326" height="44" fill="#FFFFFF" />
    <line x1="0" y1="44" x2="326" y2="44" stroke="#D1D1D6" stroke-width="1" />
  </g>

  <!-- Hairline Window Border -->
  <rect x="0.5" y="0.5" width="325" height="315" rx="9.5" fill="none" stroke="#4A4A4D" stroke-width="1" />

  <!-- macOS Traffic Lights -->
  <circle cx="24" cy="22" r="7" fill="#FF5F57" stroke="#E0443E" stroke-width="0.5" />
  <circle cx="46" cy="22" r="7" fill="#FEBC2E" stroke="#D89E24" stroke-width="0.5" />
  <circle cx="68" cy="22" r="7" fill="#28C840" stroke="#1AAB29" stroke-width="0.5" />

  <!-- Window Title -->
  <text x="163" y="27" fill="#333333" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif" font-size="15" font-weight="600" text-anchor="middle">dreleztm@github.com</text>

  <!-- Prompt Top (typing command) -->
  <text x="24" y="82" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" clip-path="url(#cmdClip)">
    <tspan font-weight="bold">dreleztm ~ % </tspan><tspan>streak --now</tspan>
  </text>

  <!-- Hero Current Streak (line-by-line) -->
  <text x="163" y="156" fill="#FEDC00" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="48" font-weight="bold" text-anchor="middle" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="0.9s" fill="freeze" />
    ${stats.currentStreak}
  </text>
  <text x="163" y="188" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="16" font-weight="600" text-anchor="middle" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.05s" fill="freeze" />
    Current Streak
  </text>

  <!-- Divider -->
  <line x1="28" y1="212" x2="298" y2="212" stroke="#3A3A3C" stroke-width="1" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.2s" fill="freeze" />
  </line>

  <!-- Current Date -->
  <text x="163" y="242" fill="#8E8E93" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="15" text-anchor="middle" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.35s" fill="freeze" />
    ${escapeXml(todayLabel)}
  </text>

  <!-- Prompt Bottom -->
  <text x="24" y="286" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.55s" fill="freeze" />
    <tspan font-weight="bold">dreleztm ~ %</tspan><tspan fill="#FEDC00" dx="14" dy="-0.5">█<animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite" /></tspan>
  </text>
  </g>
</svg>
`;
  fs.writeFileSync(filePath, svg, "utf8");
}

function updateLongestStreakSvg(stats) {
  const filePath = path.join(ASSETS_DIR, "socials.svg");
  const rangeLabel =
    stats.longest > 0
      ? `${formatShortDate(stats.longestStart)} - ${formatShortDate(stats.longestEnd)}`
      : "No Streak";

  const svg = `<svg width="337" height="316" viewBox="0 0 337 316" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="windowClip">
      <rect x="0" y="0" width="326" height="316" rx="10" />
    </clipPath>
    <clipPath id="cmdClip">
      <rect x="0" y="60" width="164" height="32">
        <animate attributeName="width" values="164;175;186;197;208;219;230;241;252;263;274;320" dur="0.65s" begin="0.15s" calcMode="discrete" fill="freeze" />
      </rect>
    </clipPath>
  </defs>

  <g transform="translate(11, 0)">
  <!-- Window Body -->
  <rect x="0" y="0" width="326" height="316" rx="10" fill="#1E1E1E" />

  <!-- Clipped Title Bar & Divider -->
  <g clip-path="url(#windowClip)">
    <rect x="0" y="0" width="326" height="44" fill="#FFFFFF" />
    <line x1="0" y1="44" x2="326" y2="44" stroke="#D1D1D6" stroke-width="1" />
  </g>

  <!-- Hairline Window Border -->
  <rect x="0.5" y="0.5" width="325" height="315" rx="9.5" fill="none" stroke="#4A4A4D" stroke-width="1" />

  <!-- macOS Traffic Lights -->
  <circle cx="24" cy="22" r="7" fill="#FF5F57" stroke="#E0443E" stroke-width="0.5" />
  <circle cx="46" cy="22" r="7" fill="#FEBC2E" stroke="#D89E24" stroke-width="0.5" />
  <circle cx="68" cy="22" r="7" fill="#28C840" stroke="#1AAB29" stroke-width="0.5" />

  <!-- Window Title -->
  <text x="163" y="27" fill="#333333" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif" font-size="15" font-weight="600" text-anchor="middle">dreleztm@github.com</text>

  <!-- Prompt Top (typing command) -->
  <text x="24" y="82" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" clip-path="url(#cmdClip)">
    <tspan font-weight="bold">dreleztm ~ % </tspan><tspan>streak --max</tspan>
  </text>

  <!-- Hero Longest Streak (line-by-line) -->
  <text x="163" y="156" fill="#FEDC00" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="48" font-weight="bold" text-anchor="middle" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="0.9s" fill="freeze" />
    ${stats.longest}
  </text>
  <text x="163" y="188" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="16" font-weight="600" text-anchor="middle" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.05s" fill="freeze" />
    Longest Streak
  </text>

  <!-- Divider -->
  <line x1="28" y1="212" x2="298" y2="212" stroke="#3A3A3C" stroke-width="1" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.2s" fill="freeze" />
  </line>

  <!-- Date Range -->
  <text x="163" y="242" fill="#8E8E93" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="15" text-anchor="middle" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.35s" fill="freeze" />
    ${escapeXml(rangeLabel)}
  </text>

  <!-- Prompt Bottom -->
  <text x="24" y="286" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.55s" fill="freeze" />
    <tspan font-weight="bold">dreleztm ~ %</tspan><tspan fill="#FEDC00" dx="14" dy="-0.5">█<animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite" /></tspan>
  </text>
  </g>
</svg>
`;
  fs.writeFileSync(filePath, svg, "utf8");
}

function updateLanguagesSvg(languages) {
  const filePath = path.join(ASSETS_DIR, "languages.svg");
  const totalBytes = languages.reduce((sum, l) => sum + l.bytes, 0) || 1;
  const top8 = languages.slice(0, 8);
  const topBytes = top8.reduce((sum, l) => sum + l.bytes, 0);
  const otherBytes = Math.max(0, totalBytes - topBytes);

  const barWidth = 962;
  let curX = 24;
  const barSegments = [];
  for (const lang of top8) {
    const w = (lang.bytes / totalBytes) * barWidth;
    barSegments.push(
      `    <rect x="${curX.toFixed(1)}" y="104" width="${w.toFixed(1)}" height="18" fill="${lang.color}" />`
    );
    curX += w;
  }
  if (otherBytes > 0) {
    const w = Math.max(0, 24 + barWidth - curX);
    barSegments.push(
      `    <rect x="${curX.toFixed(1)}" y="104" width="${w.toFixed(1)}" height="18" fill="#6E6E73" />`
    );
  }

  const col1 = top8.slice(0, 4);
  const col2 = top8.slice(4, 8);
  const rowYs = [144, 174, 204, 234];

  const renderCol = (items, rectX, labelX, pctX) =>
    items
      .map((lang, i) => {
        const y = rowYs[i];
        const pct = ((lang.bytes / totalBytes) * 100).toFixed(2);
        const begin = (1.25 + i * 0.14).toFixed(2);
        return [
          `    <g opacity="0">`,
          `      <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="${begin}s" fill="freeze" />`,
          `      <rect x="${rectX}" y="${y}" width="12" height="12" fill="${lang.color}" />`,
          `      <text x="${labelX}" y="${y + 12}" fill="#F5F5F7">${escapeXml(lang.name)}</text>`,
          `      <text x="${pctX}" y="${y + 12}" fill="#8E8E93" text-anchor="end">${pct}%</text>`,
          `    </g>`,
        ].join("\n");
      })
      .join("\n\n");

  const svg = `<svg width="1010" height="316" viewBox="0 0 1010 316" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="windowClip">
      <rect x="0" y="0" width="1010" height="316" rx="10" />
    </clipPath>
    <clipPath id="cmdClip">
      <rect x="0" y="60" width="164" height="32">
        <animate attributeName="width" values="164;175;186;197;208;219;230;241;252;263;274;285;296;307;318;380" dur="0.75s" begin="0.15s" calcMode="discrete" fill="freeze" />
      </rect>
    </clipPath>
    <clipPath id="barClip">
      <rect x="24" y="104" width="962" height="18" rx="0" />
    </clipPath>
    <clipPath id="barReveal">
      <rect x="24" y="104" width="0" height="18">
        <animate attributeName="width" from="0" to="962" dur="0.35s" begin="0.95s" fill="freeze" />
      </rect>
    </clipPath>
  </defs>

  <!-- Window Body -->
  <rect x="0" y="0" width="1010" height="316" rx="10" fill="#1E1E1E" />

  <!-- Clipped Title Bar & Divider -->
  <g clip-path="url(#windowClip)">
    <rect x="0" y="0" width="1010" height="44" fill="#FFFFFF" />
    <line x1="0" y1="44" x2="1010" y2="44" stroke="#D1D1D6" stroke-width="1" />
  </g>

  <!-- Hairline Window Border -->
  <rect x="0.5" y="0.5" width="1009" height="315" rx="9.5" fill="none" stroke="#4A4A4D" stroke-width="1" />

  <!-- macOS Traffic Lights -->
  <circle cx="24" cy="22" r="7" fill="#FF5F57" stroke="#E0443E" stroke-width="0.5" />
  <circle cx="46" cy="22" r="7" fill="#FEBC2E" stroke="#D89E24" stroke-width="0.5" />
  <circle cx="68" cy="22" r="7" fill="#28C840" stroke="#1AAB29" stroke-width="0.5" />

  <!-- Window Title -->
  <text x="505" y="27" fill="#333333" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif" font-size="15" font-weight="600" text-anchor="middle">dreleztm@github.com</text>

  <!-- Prompt Top (typing command) -->
  <text x="24" y="82" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" clip-path="url(#cmdClip)">
    <tspan font-weight="bold">dreleztm ~ % </tspan><tspan>languages --top</tspan>
  </text>

  <!-- Stacked Language Bar -->
  <g clip-path="url(#barReveal)">
    <g clip-path="url(#barClip)" shape-rendering="crispEdges">
${barSegments.join("\n")}
    </g>
  </g>

  <!-- Legend Column 1 -->
  <g font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="17">
${renderCol(col1, 24, 48, 478)}
  </g>

  <!-- Legend Column 2 -->
  <g font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="17">
${renderCol(col2, 532, 556, 986)}
  </g>

  <!-- Prompt Bottom -->
  <text x="24" y="286" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.9s" fill="freeze" />
    <tspan font-weight="bold">dreleztm ~ %</tspan><tspan fill="#FEDC00" dx="14" dy="-0.5">█<animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite" /></tspan>
  </text>
</svg>
`;
  fs.writeFileSync(filePath, svg, "utf8");
}

function updateContributionsSvg(lastYearWeeks, lastYearTotal) {
  const filePath = path.join(ASSETS_DIR, "contributions.svg");
  const weeks = lastYearWeeks.slice(-53);
  const cellSize = 13;
  const step = 17;
  const gridY = 128;
  // Right-align grid cleanly to x=986 (24px right margin)
  const gridWidth = (weeks.length - 1) * step + cellSize;
  const gridX = 986 - gridWidth;

  const rects = [];
  const monthLabels = [];
  let lastMonthKey = "";
  let lastLabelX = -100;

  weeks.forEach((week, wIdx) => {
    const x = gridX + wIdx * step;
    for (const day of week) {
      const [y, m, d] = day.date.split("-").map(Number);
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      const cy = gridY + dow * step;
      const lvl = Math.min(4, Math.max(0, day.level));
      rects.push(`    <rect x="${x}" y="${cy}" width="${cellSize}" height="${cellSize}" fill="${CONTRIB_PALETTE[lvl]}" />`);

      const monthKey = `${y}-${m}`;
      if (monthKey !== lastMonthKey && d <= 7 && x - lastLabelX >= 36) {
        lastMonthKey = monthKey;
        lastLabelX = x;
        monthLabels.push(
          `    <text x="${x}" y="118" fill="#8E8E93" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="13">${formatMonthShort(day.date)}</text>`
        );
      }
    }
  });

  const totalFormatted = lastYearTotal.toLocaleString("en-US");

  const svg = `<svg width="1010" height="330" viewBox="0 0 1010 330" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="windowClip">
      <rect x="0" y="0" width="1010" height="330" rx="10" />
    </clipPath>
    <clipPath id="cmdClip">
      <rect x="0" y="60" width="164" height="32">
        <animate attributeName="width" values="164;175;186;197;208;219;230;241;252;263;274;285;296;307;318;329;340;351;362;373;384;395;406;417;460" dur="0.9s" begin="0.15s" calcMode="discrete" fill="freeze" />
      </rect>
    </clipPath>
    <clipPath id="gridReveal">
      <rect x="20" y="122" width="974" height="0">
        <animate attributeName="height" values="0;22;39;56;73;90;107;130" dur="0.65s" begin="1.25s" calcMode="discrete" fill="freeze" />
      </rect>
    </clipPath>
  </defs>

  <!-- Window Body -->
  <rect x="0" y="0" width="1010" height="330" rx="10" fill="#1E1E1E" />

  <!-- Clipped Title Bar & Divider -->
  <g clip-path="url(#windowClip)">
    <rect x="0" y="0" width="1010" height="44" fill="#FFFFFF" />
    <line x1="0" y1="44" x2="1010" y2="44" stroke="#D1D1D6" stroke-width="1" />
  </g>

  <!-- Hairline Window Border -->
  <rect x="0.5" y="0.5" width="1009" height="329" rx="9.5" fill="none" stroke="#4A4A4D" stroke-width="1" />

  <!-- macOS Traffic Lights -->
  <circle cx="24" cy="22" r="7" fill="#FF5F57" stroke="#E0443E" stroke-width="0.5" />
  <circle cx="46" cy="22" r="7" fill="#FEBC2E" stroke="#D89E24" stroke-width="0.5" />
  <circle cx="68" cy="22" r="7" fill="#28C840" stroke="#1AAB29" stroke-width="0.5" />

  <!-- Window Title -->
  <text x="505" y="27" fill="#333333" font-family="-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', sans-serif" font-size="15" font-weight="600" text-anchor="middle">dreleztm@github.com</text>

  <!-- Prompt Top (typing command) -->
  <text x="24" y="82" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" clip-path="url(#cmdClip)">
    <tspan font-weight="bold">dreleztm ~ % </tspan><tspan>contributions --last-year</tspan>
  </text>

  <!-- Summary right-aligned -->
  <text x="986" y="82" fill="#8E8E93" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="14" text-anchor="end" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.1s" fill="freeze" />
    <tspan fill="#FEDC00" font-weight="bold">${escapeXml(totalFormatted)}</tspan><tspan> contributions</tspan>
  </text>

  <!-- Month Labels -->
  <g opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.1s" fill="freeze" />
${monthLabels.join("\n")}
  </g>

  <!-- Contribution Rows (Sun -> Sat line-by-line) -->
  <g clip-path="url(#gridReveal)">
    <!-- Day Labels -->
    <g fill="#8E8E93" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="13">
      <text x="24" y="${gridY + 1 * step + 11}">Mon</text>
      <text x="24" y="${gridY + 3 * step + 11}">Wed</text>
      <text x="24" y="${gridY + 5 * step + 11}">Fri</text>
    </g>

    <!-- Contribution Cells -->
    <g shape-rendering="crispEdges">
${rects.join("\n")}
    </g>
  </g>

  <!-- Legend -->
  <g font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="13" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="1.95s" fill="freeze" />
    <text x="856" y="274" fill="#8E8E93" text-anchor="end">Less</text>
    <rect x="864" y="263" width="13" height="13" fill="#2A2A2D" />
    <rect x="881" y="263" width="13" height="13" fill="#5C5100" />
    <rect x="898" y="263" width="13" height="13" fill="#968400" />
    <rect x="915" y="263" width="13" height="13" fill="#CFB500" />
    <rect x="932" y="263" width="13" height="13" fill="#FEDC00" />
    <text x="986" y="274" fill="#8E8E93" text-anchor="end">More</text>
  </g>

  <!-- Prompt Bottom -->
  <text x="24" y="300" fill="#F5F5F7" font-family="'SF Mono', Menlo, Monaco, Consolas, monospace" font-size="18" opacity="0">
    <animate attributeName="opacity" from="0" to="1" dur="0.15s" begin="2.1s" fill="freeze" />
    <tspan font-weight="bold">dreleztm ~ %</tspan><tspan fill="#FEDC00" dx="14" dy="-0.5">█<animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite" /></tspan>
  </text>
</svg>
`;
  fs.writeFileSync(filePath, svg, "utf8");
}

async function main() {
  const todayStr = getTodayInTimezone(TIMEZONE);
  const data = TOKEN
    ? await fetchDataViaGraphQL(todayStr)
    : await fetchDataViaPublicREST(todayStr);

  const stats = computeStats(data.allDays, data.profile.createdYmd, todayStr);

  updateProfileSvg(data.profile);
  updateTotalContribSvg(stats, data.profile.createdYmd);
  updateCurrentStreakSvg(stats, todayStr);
  updateLongestStreakSvg(stats);
  updateLanguagesSvg(data.languages);
  updateContributionsSvg(data.lastYearWeeks, data.lastYearTotal);

  console.log(`Updated SVGs for @${USERNAME} (${todayStr}):`);
  console.log(`  Repos: ${data.profile.repos} | Stars: ${data.profile.stars} | Followers: ${data.profile.followers} | Following: ${data.profile.following}`);
  console.log(`  Total Contribs: ${stats.totalContributions} | Last Year: ${data.lastYearTotal} | Current Streak: ${stats.currentStreak} | Longest: ${stats.longest} (${stats.longestStart}..${stats.longestEnd})`);
  console.log(`  Top Languages: ${data.languages.slice(0, 4).map((l) => l.name).join(", ")}`);
}

main().catch((err) => {
  console.error("Failed to update SVGs:", err);
  process.exit(1);
});

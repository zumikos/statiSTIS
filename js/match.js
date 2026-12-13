function matchSchedule(...entries) {
    return entries.map(entry => entry.startsWith("Č") ? entry : {
        home: entry[0], away: entry[2]
    });
}

function singlesOrder(home, away) {
    return [...home].map((player, index) => `${player}-${away[index]}`);
}

const MATCH_FORMATS = {
    "4v4-18": {
        label: "4v4, 18 zápasů", players: 4,
        fixtures: matchSchedule("Č1", "Č2", ...singlesOrder("ABCDBCDACDABDABC", "XYZUXYZUXYZUXYZU"))
    },
    "4v4-14": {
        label: "4v4, 14 zápasů", players: 4,
        fixtures: matchSchedule("Č1", "Č2", ...singlesOrder("ABCDBCDACDAB", "XYZUXYZUXYZU"))
    },
    "4v4-10": {
        label: "4v4, 10 zápasů", players: 4,
        fixtures: matchSchedule("Č1", "Č2", "A-Y", "C-U", "B-X", "D-Z", "A-X", "C-Z", "B-Y", "D-U")
    },
    "3v3-10": {
        label: "3v3, 10 zápasů", players: 3,
        fixtures: matchSchedule("Č1", "A-X", "B-Y", "C-Z", "B-X", "A-Z", "C-Y", "B-Z", "C-X", "A-Y")
    },
    "3v3-7": {
        label: "3v3, 7 zápasů", players: 3,
        fixtures: matchSchedule("A-Y", "B-X", "C-Z", "Č1", "A-X", "C-Y", "B-Z")
    },
    "3v3-5": {
        label: "3v3, 5 zápasů", players: 3,
        fixtures: matchSchedule("A-X", "B-Y", "C-Z", "A-Y", "B-X")
    },
    "2v2-5a": {
        label: "2v2, 5 zápasů a)", players: 2,
        fixtures: matchSchedule("Č1", "B-Y", "A-X", "A-Y", "B-X")
    },
    "2v2-5b": {
        label: "2v2, 5 zápasů b)", players: 2,
        fixtures: matchSchedule("A-X", "B-Y", "Č1", "A-Y", "B-X")
    }
};
const MATCH_STORAGE_KEY = "statistis-match-lineup";
const matchSlots = [];
const matchFormatSnapshots = new Map();
const matchSingles = { home: {}, away: {} };
const matchDoubles = { home: [[], []], away: [[], []] };
const matchStatus = document.getElementById("match-status");
const matchResults = document.getElementById("match-results");
const matchStorageStatus = document.getElementById("match-storage-status");
const matchFormatSelect = document.getElementById("match-format");
Object.entries(MATCH_FORMATS).forEach(([value, format]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = format.label;
    matchFormatSelect.appendChild(option);
});

function invalidateMatch() {
    matchResults.hidden = true;
    matchStatus.textContent = "";
}

function createMatchSlot(team, letter, containerId, label = letter) {
    const side = team === "home" ? "domácího" : "hostujícího";
    const row = document.createElement("div");
    row.className = "match-player";
    row.innerHTML = `
        <strong>${letter}</strong>
        <div class="match-player-entry">
            <form class="entity-search match-search" role="search">
                <input type="search" aria-label="Jméno ${side} hráče ${label}" placeholder="Jméno hráče" autocomplete="off">
                <button type="submit" aria-label="Vyhledat hráče ${label}" title="Vyhledat">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="M15.5 15.5 21 21"></path></svg>
                </button>
            </form>
            <div class="match-selected" hidden></div>
            <p class="match-slot-status" role="status"></p>
            <div class="match-search-results"></div>
        </div>
        <label class="match-rating-label">STR <input type="number" min="1" max="3000" step="1" inputmode="numeric" value="1000" aria-label="STR ${side} hráče ${label}"></label>`;
    document.getElementById(containerId).appendChild(row);

    const slot = {
        team, letter, label, player: null, request: 0, row,
        form: row.querySelector("form"),
        search: row.querySelector('input[type="search"]'),
        rating: row.querySelector('input[type="number"]'),
        selected: row.querySelector(".match-selected"),
        status: row.querySelector(".match-slot-status")
    };
    const resultList = createPaginatedResultList(
        row.querySelector(".match-search-results"),
        player => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "search-result comparison-result";
            const name = document.createElement("strong");
            name.textContent = player["Hráč"];
            const details = document.createElement("span");
            details.textContent = formatPlayerSearchDetails(player);
            button.append(name, details);
            button.addEventListener("click", () => selectMatchPlayer(slot, player));
            return button;
        }, 10
    );

    slot.form.addEventListener("submit", async event => {
        event.preventDefault();
        const query = slot.search.value.trim();
        const request = ++slot.request;
        resultList.clear();
        if (normalizeText(query, true).length < 2) {
            slot.status.textContent = "Zadejte alespoň dva znaky.";
            return;
        }
        slot.status.textContent = "Načítám hráče…";
        try {
            const matches = await findPlayers(query);
            if (request !== slot.request) return;
            slot.status.textContent = matches.length ? `Nalezeno hráčů: ${matches.length}` : "Žádný hráč nebyl nalezen.";
            resultList.show(matches);
        } catch {
            if (request === slot.request) slot.status.textContent = "Seznam hráčů se nepodařilo načíst.";
        }
    });

    slot.clear = (focus = true) => {
        slot.request += 1;
        slot.player = null;
        slot.rating.value = "";
        slot.selected.hidden = true;
        slot.form.hidden = false;
        slot.search.value = "";
        slot.status.textContent = "";
        resultList.clear();
        if (focus) slot.search.focus();
        invalidateMatch();
    };
    slot.showPlayer = (player, rating) => {
        slot.request += 1;
        slot.player = player;
        slot.rating.value = rating?.rating ?? "";
        slot.selected.replaceChildren();
        const details = document.createElement("div");
        const name = document.createElement("strong");
        name.appendChild(createPlayerProfileLink(player.ID, player["Hráč"]));
        const description = document.createElement("span");
        description.textContent = formatPlayerSearchDetails(player);
        details.append(name, description);
        const change = document.createElement("button");
        change.type = "button";
        change.className = "button";
        change.textContent = "Změnit";
        change.addEventListener("click", () => {
            slot.clear();
            matchSlotChanged(slot);
        });
        slot.selected.append(details, change);
        slot.selected.hidden = false;
        slot.form.hidden = true;
        resultList.clear();
        slot.status.textContent = rating ? "" : "STR není k dispozici; zadejte ho ručně.";
        invalidateMatch();
    };
    slot.rating.addEventListener("input", () => matchSlotChanged(slot));
    matchSlots.push(slot);
    return slot;
}

async function selectMatchPlayer(slot, summary) {
    const request = ++slot.request;
    slot.status.textContent = "Načítám hráče…";
    try {
        const player = await loadPlayer(summary.ID);
        if (request !== slot.request) return;
        if (!player) throw Error("Hráč nebyl nalezen.");
        slot.showPlayer(player, latestPlayerRating(player));
        matchSlotChanged(slot);
    } catch {
        if (request === slot.request) slot.status.textContent = "Hráče se nepodařilo načíst.";
    }
}

function matchSlotChanged(slot) {
    invalidateMatch();
    if (slot.double) {
        slot.autoFill = false;
        return;
    }
    const index = (slot.team === "home" ? "ABCD" : "XYZU").indexOf(slot.letter);
    const doubleSlot = matchDoubles[slot.team][Math.floor(index / 2)][index % 2];
    if (!doubleSlot.autoFill) return;
    if (slot.player) {
        const rating = slot.rating.value === "" ? null : { rating: slot.rating.value };
        doubleSlot.showPlayer(slot.player, rating);
    } else {
        doubleSlot.clear(false);
        doubleSlot.rating.value = slot.rating.value;
    }
}

for (const team of ["home", "away"]) {
    for (const letter of team === "home" ? "ABCD" : "XYZU") {
        matchSingles[team][letter] = createMatchSlot(team, letter, `match-${team}-players`);
    }
    for (let pair = 1; pair <= 2; pair += 1) {
        for (let player = 1; player <= 2; player += 1) {
            const slot = createMatchSlot(
                team, team === "home" ? `Č${pair}-${player}` : `Č${pair}'-${player}`,
                `match-${team}-double-${pair}`,
                team === "home" ? `Č${pair}-${player}` : `Č${pair}'-${player}`
            );
            slot.double = true;
            slot.autoFill = true;
            matchDoubles[team][pair - 1].push(slot);
        }
    }
}

function slotRating(slot) {
    return slot.rating.value.trim() === "" ? null : Number(slot.rating.value);
}

function matchParticipant(slots) {
    return {
        rating: slots.reduce((sum, slot) => sum + slotRating(slot), 0) / slots.length,
        symbol: slots.map(slot => slot.label).join(", "),
        label: slots.map(slot => slot.player?.["Hráč"] || `STR ${formatThousands(slotRating(slot))}`)
            .join(", ")
    };
}

function matchFixtures() {
    const fixtures = [];
    let singlesNumber = 0;
    return MATCH_FORMATS[matchFormatSelect.value].fixtures.map(fixture => {
        let home;
        let away;
        let type;
        if (typeof fixture === "string") {
            const pairIndex = Number(fixture.slice(1)) - 1;
            type = `${fixture}`;
            home = matchParticipant(matchDoubles.home[pairIndex]);
            away = matchParticipant(matchDoubles.away[pairIndex]);
        } else {
            singlesNumber += 1;
            type = `D${String(singlesNumber).padStart(2, "0")}`;
            home = matchParticipant([matchSingles.home[fixture.home]]);
            away = matchParticipant([matchSingles.away[fixture.away]]);
        }
        return { type, home, away, chance: strWinProbability(home.rating, away.rating) };
    });
}

function activeMatchSlots() {
    const usedSingles = { home: new Set(), away: new Set() };
    const usedDoubles = { home: new Set(), away: new Set() };
    MATCH_FORMATS[matchFormatSelect.value].fixtures.forEach(fixture => {
        if (typeof fixture === "string") {
            const pair = Number(fixture.slice(1)) - 1;
            usedDoubles.home.add(pair);
            usedDoubles.away.add(pair);
        } else {
            usedSingles.home.add(fixture.home);
            usedSingles.away.add(fixture.away);
        }
    });
    return [
        ...[...usedSingles.home].map(letter => matchSingles.home[letter]),
        ...[...usedSingles.away].map(letter => matchSingles.away[letter]),
        ...[...new Set([...usedDoubles.home, ...usedDoubles.away])].flatMap(pair =>
            [...matchDoubles.home[pair], ...matchDoubles.away[pair]]
        )
    ];
}

function updateMatchFormat() {
    const format = MATCH_FORMATS[matchFormatSelect.value];
    const hasDraw = format.fixtures.length % 2 === 0;
    document.getElementById("match-draw-card").hidden = !hasDraw;
    document.querySelector(".match-summary").classList.toggle("no-draw", !hasDraw);
    document.getElementById("match-doubles-section").hidden =
        !format.fixtures.some(fixture => typeof fixture === "string");
    for (const [team, letters] of [["home", "ABCD"], ["away", "XYZU"]]) {
        [...letters].forEach((letter, index) => {
            matchSingles[team][letter].row.hidden = index >= format.players;
        });
        matchDoubles[team].forEach((pair, index) => {
            pair.forEach(slot => slot.row.hidden = !format.fixtures.includes(`Č${index + 1}`));
        });
    }
    invalidateMatch();
}

function showMatchError(message) {
    matchStatus.textContent = message;
    matchStatus.focus({ preventScroll: true });
    matchStatus.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center"
    });
}

function matchOutcome(fixtures) {
    const target = Math.floor(fixtures.length / 2) + 1;
    const scoreBase = fixtures.length + 1;
    let states = new Map([[0, 1]]);
    for (const fixture of fixtures) {
        const next = new Map();
        const add = (score, probability) => next.set(score, (next.get(score) || 0) + probability);
        for (const [score, probability] of states) {
            const home = Math.floor(score / scoreBase);
            const away = score % scoreBase;
            if (home >= target || away >= target) {
                add(score, probability);
                continue;
            }
            const chance = fixture.chance;
            add((home + 1) * scoreBase + away, probability * chance);
            add(home * scoreBase + away + 1, probability * (1 - chance));
        }
        states = next;
    }
    const outcome = { home: 0, draw: 0, away: 0 };
    for (const [score, probability] of states) {
        const home = Math.floor(score / scoreBase);
        const away = score % scoreBase;
        if (home >= target) outcome.home += probability;
        else if (away >= target) outcome.away += probability;
        else outcome.draw += probability;
    }
    return outcome;
}

const formatMatchPercent = value => `${(value * 100).toLocaleString("cs-CZ", {
    minimumFractionDigits: 1, maximumFractionDigits: 1
})} %`;

function calculateMatch() {
    invalidateMatch();
    const usedSlots = activeMatchSlots();
    const missing = usedSlots.find(slot =>
        slot.rating.value.trim() === "" || !Number.isInteger(slotRating(slot)) ||
        slotRating(slot) < 1 || slotRating(slot) > 3000
    );
    if (missing) {
        showMatchError(`Zadejte celé STR od 1 do 3 000 pro ${missing.team === "home" ? "domácího" : "hostujícího"} hráče ${missing.label}.`);
        return;
    }
    const ids = usedSlots.filter(slot => !slot.double)
        .filter(slot => slot.player).map(slot => String(slot.player.ID));
    if (new Set(ids).size !== ids.length) {
        showMatchError("Stejný hráč nemůže být ve dvou pozicích pro dvouhry.");
        return;
    }
    for (const pair of [...matchDoubles.home, ...matchDoubles.away].filter(pair => pair.some(slot => usedSlots.includes(slot)))) {
        if (pair[0].player && pair[1].player && String(pair[0].player.ID) === String(pair[1].player.ID)) {
            showMatchError("Ve stejné čtyřhře nemůže být jeden hráč dvakrát.");
            return;
        }
    }

    const fixtures = matchFixtures();
    const outcome = matchOutcome(fixtures);
    document.getElementById("match-home-win").textContent = formatMatchPercent(outcome.home);
    document.getElementById("match-draw").textContent = formatMatchPercent(outcome.draw);
    document.getElementById("match-away-win").textContent = formatMatchPercent(outcome.away);

    const body = document.getElementById("match-fixtures");
    body.replaceChildren();
    fixtures.forEach(fixture => {
        const row = document.createElement("tr");
        [fixture.type, fixture.home.symbol, fixture.home.label, fixture.away.symbol, fixture.away.label,
            formatMatchPercent(fixture.chance), formatMatchPercent(1 - fixture.chance)]
            .forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value;
                row.appendChild(cell);
            });
        body.appendChild(row);
    });
    matchResults.hidden = false;
    matchResults.scrollIntoView({
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start"
    });
}

document.getElementById("match-calculate").addEventListener("click", calculateMatch);

function matchSlotData(slot) {
    const player = slot.player && Object.fromEntries(
        ["ID", "Hráč", "Oddíl", "Rok narození"].map(key => [key, slot.player[key]])
    );
    return { player, rating: slot.rating.value, autoFill: slot.autoFill };
}

function restoreMatchSlot(slot, data) {
    if (data?.player?.ID && data.player["Hráč"]) {
        slot.showPlayer(data.player, data.rating ? { rating: data.rating } : null);
    } else {
        slot.clear(false);
    }
    slot.rating.value = data?.rating ?? "";
    if (slot.double) slot.autoFill = data?.autoFill !== false;
}

function savedMatchForFormat(formatId) {
    const key = `${MATCH_STORAGE_KEY}:${formatId}`;
    const stored = localStorage.getItem(key) ||
        (formatId === "4v4-18" ? localStorage.getItem(MATCH_STORAGE_KEY) : null);
    if (!stored) return null;
    const saved = JSON.parse(stored);
    return Array.isArray(saved) && saved.length === matchSlots.length ? saved : null;
}

function applyMatchLineup(saved) {
    if (saved) {
        matchSlots.forEach((slot, index) => restoreMatchSlot(slot, saved[index]));
    } else {
        matchSlots.forEach(slot => {
            slot.clear(false);
            slot.rating.value = "1000";
            if (slot.double) slot.autoFill = true;
        });
    }
}

matchFormatSelect.addEventListener("change", () => {
    const previousFormat = matchFormatSelect.dataset.loadedFormat;
    if (previousFormat) matchFormatSnapshots.set(previousFormat, matchSlots.map(matchSlotData));
    updateMatchFormat();
    const formatId = matchFormatSelect.value;
    let saved = matchFormatSnapshots.get(formatId);
    try {
        saved ||= savedMatchForFormat(formatId);
        matchStorageStatus.textContent = saved ? "Uložená sestava tohoto formátu byla načtena." : "";
    } catch {
        matchStorageStatus.textContent = "Uloženou sestavu se nepodařilo načíst.";
    }
    applyMatchLineup(saved);
    matchFormatSelect.dataset.loadedFormat = formatId;
});

document.getElementById("match-save").addEventListener("click", () => {
    try {
        const lineup = matchSlots.map(matchSlotData);
        localStorage.setItem(`${MATCH_STORAGE_KEY}:${matchFormatSelect.value}`, JSON.stringify(lineup));
        matchFormatSnapshots.set(matchFormatSelect.value, lineup);
        matchStorageStatus.textContent = `Sestava pro formát ${MATCH_FORMATS[matchFormatSelect.value].label} byla uložena v tomto prohlížeči.`;
    } catch {
        matchStorageStatus.textContent = "Sestavu se nepodařilo uložit v tomto prohlížeči.";
    }
});

updateMatchFormat();
matchFormatSelect.dataset.loadedFormat = matchFormatSelect.value;
try {
    const saved = savedMatchForFormat(matchFormatSelect.value);
    if (saved) {
        applyMatchLineup(saved);
        matchStorageStatus.textContent = "Uložená sestava tohoto formátu byla načtena.";
    }
} catch {
    matchStorageStatus.textContent = "Uloženou sestavu se nepodařilo načíst.";
}

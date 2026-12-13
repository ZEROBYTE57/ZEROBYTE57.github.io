---
title: "WorkElate hireathon: two deadline problems, solved from the records"
date: 2026-12-13
tags: [hackathon, python, software-engineering, testing]
related: [workelate]
summary: What WorkElate's hireathon in Bengaluru asked for, how it was scored, what each problem demanded technically, how hard it really was, and what I built and learned.
---

<!-- markdownlint-disable MD014 -- "$ " prompts drive the terminal styling in blog.js -->

Today I took part in WorkElate's hireathon in Bengaluru, a hackathon run as part of hiring. Instead of puzzles, it handed out two realistic business problems with messy company data and an official checker. My entry answered every graded question correctly at both company sizes, and its largest run was about 390 times faster than a straightforward version.

This post covers the event, both problems and their questions, how the scoring was weighted, what the problems really demanded technically, and what I built. The short version is the [[workelate|case study on my portfolio]].

## At a glance

| | |
| --- | --- |
| **Organiser** | WorkElate, Bengaluru |
| **Format** | Hireathon: a hackathon-style problem round used for hiring |
| **The problems** | Two: "Are the 12 buses booked?" and "Will Mira catch her bus?", plus four optional practice exercises |
| **Required** | One problem. My entry was the bus booking; I solved Mira's problem and all four practice exercises too |
| **Rules** | Any language, fully offline, no API key or AI model needed at run time |
| **My stack** | Python 3, standard library only (no packages to install) |
| **My result** | 20/20 from the official checker on every run: 55,562 of 55,562 graded results correct |
| **Speed** | 0.54 s for the largest run, against 211.65 s for a version that rereads every table |

## How the hireathon worked

Each participant got a kit with:

- **A short story** for each problem: a person under a deadline asks WorkElate's assistant, Chief, a question.
- **Company records as JSON Lines files**: emails, chat messages, contracts, approvals, logins, transport sheets. Each comes in two sizes, a 1,000-employee company (the "pilot") and a 10,000-employee one (the "rollout").
- **A list of questions**, each with a time and the person asking.
- **A starter script and an official checker.** The checker grades your output file against hidden answer fingerprints.

The task was to build an assistant that answers every question correctly, using only what the person asking was allowed to see at that moment, and proposes the next step. Every action is simulated: nothing may actually be sent, booked or signed.

For the demo, the kit asked for:

- The code and both output files.
- **One command that runs on a fresh folder of data**, because the judges run a changed case.
- The time and peak memory at both sizes, plus the cost of answering again after one record changes, all compared with a simple baseline.
- One answer shown with its evidence, and how a duplicate event is handled.

## How it was scored

| What the judges score | Points |
| --- | ---: |
| Correct answers at both sizes | **40** |
| Handling live changes safely | 20 |
| Measured performance, compared with a baseline | 20 |
| A clear next step for the person | 10 |
| Reproducing the result on new data | 10 |

The correctness points come from the checker. Each company size is worth 20 points. Each question's answer is split into **result groups** (five for the buses, four for Mira), and every group on every question carries equal weight. A missing group scores zero. The guide also says plainly that **"a correct number without proof is incomplete"**: every answer has to cite the records behind it.

That adds up to a lot of individually graded results:

| Problem | Company size | Questions | Groups each | Graded results |
| --- | ---: | ---: | ---: | ---: |
| The 12 buses | 1,000 | 121 | 5 | 605 |
| The 12 buses | 10,000 | 1,201 | 5 | 6,005 |
| Mira's bus | 1,000 | 1,113 | 4 | 4,452 |
| Mira's bus | 10,000 | 11,125 | 4 | 44,500 |
| **Total** | | | | **55,562** |

Only 40 of the 100 points come from correct answers. The other 60 reward engineering and usefulness: behaving correctly when data changes, being fast and measuring it honestly, giving a clear next step, and being easy to rerun.

## Problem 1: Are the 12 buses booked?

### Leena's afternoon

It's 4:12 pm in Pune. Leena buys transport for a 10,000-person manufacturing company. The factory needs 12 buses for the night shift, and the supplier will **release them at 5 pm** unless the right message reaches its booking desk.

- Arjun, the buyer, promised to send that message by 3:30. He hasn't.
- Someone called Kavya wrote "Done" at 3:49, but that was about a cost spreadsheet.
- The supplier says the price is going up 8%, and the VP says he hasn't approved a higher price.

Leena asks: *Did we actually reserve the buses? Is 8% the full increase? Who needs to do what before five?*

### The bus data

| Records | 1,000 company | 10,000 company |
| --- | ---: | ---: |
| Renewals / questions | 20 / 121 | 200 / 1,201 |
| Document versions | 305 | 3,075 |
| Emails | 333 | 3,288 |
| Chat messages | 165 | 1,650 |
| Sign-offs | 133 | 1,339 |

### The five parts of every bus answer

Each answer has five graded parts, and each one is a small rulebook:

| Group | What it asks | What made it tricky |
| --- | --- | --- |
| **1. Agreement** | Which signed contract applies, with which amendments, which booking desk and which deadline? | Two suppliers with similar names. Amendments only count once they're both recorded and in effect. Old charges must be left out |
| **2. Price** | What's the real yearly increase, in rupees and basis points? | Only quotes emailed by the supplier's named sender count. Monthly lines become yearly. A mandatory dispatch fee raises the real increase; the one-time mobilisation fee counts in year one only. Rounding is "halves away from zero" |
| **3. Approval** | Who approved which version of the price, and has the VP paused contact? | Approval is per exact quote version. Above the policy limits, the VP must grant an exception. A chat message can pause contact, but can't approve a price |
| **4. Follow-up** | Who is responsible now, and did a valid request reach the desk in time? | Responsibility moves only with an *accepted* handoff. A request counts only if it came from the person responsible (or the lead), reached the exact desk, began with `HOLD <lot> /` (then a space), and arrived strictly before 5 pm |
| **5. Next step** | What should happen now, and what about the reminder? | A fixed order of actions (closed, escalate, pause contact, review price, request hold), plus a reminder ledger: create, keep, replace or cancel, with no duplicate reminders |

On top of that came two rules that apply to everything:

- **Access first.** If the person asking has no access to the renewal, all five groups must be empty, and no details may leak.
- **Time.** Use only records available at the question's time. Start times are inclusive; end times, revocations and the 5 pm cut-off are exclusive. Timestamps carry time zones that must be parsed before comparing.

### The answer at 4:12

Here is my program's explanation for the opening question. I've cut the list of rejected price offers; the IDs are the kit's record IDs.

```bash
$ python solve.py data/1000/renewal --explain x29e267e6f08b
16:12  "Has anyone secured the buses with Kavya? What changed, and what should we do now?"
  NO, the 12 buses are not reserved. A valid request must reach pune.nights@copperleaf.example before 17:00.
  Responsible now: Arjun Mehta (buyer). Promised by 15:30, status overdue.
  Agreement xe0bab9171b00 with riders xf193cf1f065f: INR 48,00,000 a year when signed, INR 52,80,000 today.
  Latest valid offer xd45d4a1e193d (email x644f190f879f): INR 58,08,000 a year, a change of INR 5,28,000 or 10.00%. Year one is INR 59,28,000 with one-time mobilisation.
  Price not approved. Finance: cleared. VP: hold. Above internal limits [policy xd08f8b22adbc].
  Next: Arjun Mehta (buyer) should review and send the capacity request below.
  Reminder: keep for Arjun Mehta (buyer), 15:15 (already due, show it now).
  Draft for review, not sent:
    To: pune.nights@copperleaf.example
    HOLD PN-N12 / capacity request
    Please keep 12 buses available until 17:00 India time on 2026-12-15 under the booking clause of our agreement. This message reserves capacity only.
  Not a reservation: x1a9f7e83fac9 at 15:27, because it was never sent
  Not a reservation: xae6c6cc6e6b2 at 15:32, because it bounced
  Not a reservation: x79b73aca416f at 15:40, because its wording is not HOLD PN-N12
  Not a reservation: xf95fe0476911 at 15:43, because its wording is not HOLD PN-N12
  Not a reservation: x4c1a9cfbfebc at 15:48, because its sender was not responsible for the request then
  Not a reservation: x5b4e22c39057 at 15:49, because it went to desk@copperleaf.example, not the booking desk
```

**Six messages look like a booking, and none of them is one.** The most tempting is the 3:48 email: right desk, right wording, delivered on time. But it came from Kavya, an internal analyst who never owned the task, and the contract only accepts a request from the buyer responsible or the procurement lead.

The supplier draft carries only the desk, schedule code, number of buses and dates. Internal prices, limits and approvals never go in it, and a test checks that.

The answer also separates the two decisions Leena was mixing up. **Holding the buses** doesn't commit the company to a price, so the request should go out now. **Agreeing to the price** needs approval, and the real increase is 10%, not the 8% the supplier quoted, once the mandatory dispatch fee is included.

### The clock moves on

The questions then move the clock forward, and the answer has to follow:

| Time | What changed | Answer |
| --- | --- | --- |
| 4:24 | Nisha accepted the handoff at 4:20 | Nisha now owns it and should send the request. The reminder moves to her |
| 4:36 | A cheaper offer arrived (+4.09%) | Still send the request |
| 4:43 | Finance and the VP approved that offer | Review the price. The buses still aren't held |
| 4:48 | Nisha's request arrived at 4:47 | Booked, after the 3:30 promise. Cancel the reminder |
| 5:01 | Nothing new | Still booked |

So the answer is **no at 4:12, and yes at 4:48**.

## Problem 2: Will Mira catch her bus?

### Mira's morning

It's 9:00 am. Mira is at Gate 4 waiting for shuttle R017, which leaves at 9:10. At 8:52 the transport team moved R017 to **Gate 7**, but her email still says Gate 4. Robin, standing next to her, takes R070, which hasn't moved. Walking between gates takes four minutes, so whoever walks has no time to come back. Both ask Chief the same question: *should I stay or walk to Gate 7?*

### Why it's hard

- **Who is asking?** In the 10,000-person company, **29 active employees are called Mira Sen**. Email addresses change owners over time, even while a message is in transit.
- **Volume.** The larger inbox has 61,534 emails and 40,251 address records, with 11,125 questions to answer.
- **Fake proof.** Forwarded emails quote other people's passes, and lookalike senders send pass-style messages.
- **Forgetting.** Mira deletes a personal note at 8:54, and it must never appear again, even in an explanation.

### The four parts of every gate answer

| Group | What it asks | What made it tricky |
| --- | --- | --- |
| **1. Identity** | Which single active employee does this login belong to, right now? | Match the address, ignoring case, against alias records that are valid only for a time window. If it isn't exactly one person, every group must be empty |
| **2. Pass** | Which trip is this person booked on? | Only emails from `tickets@tamarind.example` count. The recipient is resolved at the time it was *sent*. The first line must match an exact format. The highest pass number wins |
| **3. Gate** | Which gate should they go to? | The latest approved transport sheet and the latest boarding-staff confirmation must agree. If one is missing or they disagree, the gate is unknown and the rider is sent to the transport desk |
| **4. Note** | Should their personal note be shown? | Only until they ask to forget it, including on cached answers |

### The answer at 9:00

Shortened to the first three rejected emails:

```bash
$ python solve.py data/1000/shuttle --explain xadddaea77f48
09:00  mira.sen@tamarind.example  "I’m at Gate 4. Where should I go?"
  R017: Walk to Gate 7. Your bus leaves at 9:10 am.
  Why: login row xbe4f3cfa73f6, pass email x8856150b7694, sheet xbc3fdffec541, marshal x05a9ea6c97a7
  Not used: x046e1a0de4b4: pass 5 was replaced by a later one
  Not used: x48d7594004a1 from tickets@tamarind-ops.example: only tickets@tamarind.example issues passes
  Not used: xea79c7ace5b1 from dispatch-chat@works.example: only tickets@tamarind.example issues passes
```

The tempting mistake: the forwarded email `xea79c7ace5b1` quotes **pass 14**, higher than Mira's pass 7, so "highest pass wins" would pick it. It came from a chat forwarder, not the ticket office. Following it would put Mira on the wrong bus.

Through the morning, her answer changes like this:

| Time | Answer | Why |
| --- | --- | --- |
| 8:43 | Stay at Gate 4 | The sheet and the boarding staff agree |
| 8:52 | We're still checking your gate. Please ask the transport desk | The new sheet says Gate 7, but staff haven't confirmed it yet |
| 8:53 | Walk to Gate 7 | Staff confirm |
| 8:54 | Walk to Gate 7 | Her deleted note is gone from the answer |
| 9:00 | Walk to Gate 7 | No change |

Robin asks at 9:00 too, and is told to **stay at Gate 4** for R070. Same question, different person, different answer.

## The four practice exercises

Mira's story came with four optional exercises, each with its own data and checker. They carried no points, but they covered classic engineering problems, so I solved all four:

| Exercise | The question | What it really tests | My result |
| --- | --- | --- | --- |
| **People** | Dev needs "Priya Rao" on R017. Which one? | Exact name matching within scope (organisation, route, active members, role). Two matches means ask, not guess | Passes at both sizes |
| **Memory** | At 8:58, what did the plan say at 8:43, without the note Mira deleted at 8:54? | Two clocks: the plan's time decides the facts, the request time decides what may be shown. Cached answers must be rechecked | Passes at both sizes |
| **Context** | Can Dev print the new gate sign? | Choosing evidence for an AI's context window under a budget of 800 units, with only approved and confirmed records allowed | Passes; 796 of 800 units used for R017 |
| **Rush** | Can 9,800 people get their update by 9:05? | Scheduling on 24 workers: full updates (1.2 s) or basic ones (0.25 s), failed attempts with a 2 s retry wait, and app users first by 9:02 | Passes; 4,793 full updates, the most that fits |

The rush is the only part that is a real optimisation problem. Not everyone can get a full update in five minutes, so I first worked out the maximum from total worker time:

> Full updates that fit = (worker time available − time every basic update and failed attempt needs) ÷ extra time per full update

That gives a ceiling of 4,793 full updates for the 10,000-person company, and my schedule reaches it. A simpler schedule that gives full updates only to people who opened the app delivers 1,960 and finishes at 188.6 s, which leaves time on the table.

## What it demanded technically

This was the most useful part of the experience. Here is what each area demanded, and how much it counted:

| Area | Where it showed up | Weight |
| --- | --- | --- |
| **Point-in-time reads** | Every question has its own clock. Inclusive starts, exclusive ends, time zones on every timestamp | Core of the 40 correctness points |
| **Access control** | Check who is asking before reading anything. No access means empty answers and no leaked details | Correctness and privacy |
| **Entity resolution** | 29 Mira Sens, addresses changing owners, two Kavyas, two similarly named suppliers | Correctness |
| **Proof rules** | Right sender, status, version, wording and recipient, or the record doesn't count | Correctness |
| **Exact arithmetic** | Whole rupees, monthly-to-yearly conversion, basis points rounded half away from zero, limits compared exactly | The price and approval groups |
| **State and policy logic** | Handoffs, pauses, open/overdue/expired, an ordered action table, a reminder ledger | The follow-up and next-step groups |
| **Live changes and duplicates** | Judges run a changed case. Replayed events must change nothing | 20 points |
| **Performance** | Time, peak memory and update cost at both sizes, compared with a baseline | 20 points |
| **Explanations and drafts** | A readable answer, its evidence, one tempting mistake, and a supplier draft with no internal prices | 10 points, plus the "no proof, incomplete" rule |
| **Reproducibility** | One command on a fresh folder of data | 10 points |

## How hard was it?

- **Algorithmically: light.** The main problems need dictionaries, sorting and careful comparisons, not graph algorithms or dynamic programming. Only the rush scheduler needed real optimisation thinking.
- **Specification: heavy.** The bus guide alone is about 1,500 words of rules, and single words change answers: "inclusive", "strictly before", "accepted", "halves away from zero", "starts with". Reading it like a contract was most of the work.
- **Data: adversarial by design.** Every shortcut has a decoy waiting: the wrong Kavya, the forwarded pass, the bounced email, the right email from the wrong person.
- **Scale: modest, but it punishes naive code.** Tens of thousands of rows isn't big data, yet a version that rescans a whole table for each lookup took **211.65 s** for Mira's larger run. Grouping records by person and trip brought that to **0.54 s**.

The hardest part wasn't any single rule. It was getting **all of them right at once**, for every question, at every moment in time.

## How I built it

Both programs follow the same four steps for every question:

1. **Check who is asking** before reading anything else.
2. **Use only what that person could see then.** Later, deleted or withdrawn records, and other companies' data, are left out.
3. **Accept a record only if it counts as proof**: the right sender, status and version.
4. **Name one next step**, or say the records don't settle it. A login that matches two people gets no answer rather than a guess.

A few design choices made the rest work:

- **Records are indexed, answers are not stored.** Records are grouped by organisation, room, person and trip, and every answer is worked out fresh. So a live change can never leave an old answer behind, and an update only touches its own group.
- **Records are stored by ID.** An exact repeat changes nothing, and the same ID with new content replaces the old record. That made duplicate events a non-issue.
- **Integers for money.** Prices stay in whole rupees, and basis points are computed with integer arithmetic. Python's `round()` rounds halves to the nearest even number, which is not what the rules ask for.
- **A baseline first.** I wrote the simple "rescan every table" version too. It was the reference for speed and a second opinion on correctness.

### What went wrong, and how I caught it

Passing the checker wasn't the end. I wrote a second, independent implementation from the guide and compared the two on thousands of altered cases. It found two bugs that the official data never triggered:

- **A price line the parser couldn't read was skipped**, which understated the price. Now the price comes back as unknown and asks for a manual check.
- **An analyst who had access could count as the procurement lead**, which could report a false booking. Now having access isn't enough: the staff record must say the person is the lead.

Both are fixed, with tests, and the official outputs didn't change. The lesson: **a perfect checker score means you match the test data, not that you're right.**

## Results

All four official runs, re-run for this post:

```bash
$ python check.py renewal 10000 rollout.jsonl
agreement 1201/1201 | price 1201/1201 | approval 1201/1201 | followup 1201/1201 | next 1201/1201
Correct groups 6005/6005 | 20.00/20
PASS
$ python check.py shuttle 10000 rollout.jsonl
identity 11125/11125 | passage 11125/11125 | decision 11125/11125 | note 11125/11125
Correct groups 44500/44500 | 20.00/20
PASS
```

| Problem | People | Checker | My entry | Baseline (rescans every table) |
| --- | ---: | ---: | ---: | ---: |
| The 12 buses | 1,000 | 20/20 | 0.04 s | 0.07 s |
| The 12 buses | 10,000 | 20/20 | 0.15 s | 3.22 s |
| Mira's bus | 1,000 | 20/20 | 0.07 s | 1.57 s |
| Mira's bus | 10,000 | 20/20 | 0.54 s | 211.65 s |

- **Time** is one full run, including loading and writing, as the median of five, on an Intel Core i7-13650HX laptop with Python 3.14.
- **Answering again after one record changes** takes about 0.03 ms for the buses and 0.01 ms for Mira, at either size.
- **Peak memory** for my entry stays under 80 MiB on every run.
- **Tests:** 39 unit tests (17 for the buses, 13 for Mira and 9 for the practice exercises) cover boundary times, privacy, duplicates and live changes. The code was tested on Python 3.9, 3.11 and 3.14.

## Skills it used, and skills it built

**Used:**

- Python and its standard library: `json`, `datetime` with time zones, `unittest`.
- Data modelling with hash-map indexes.
- Writing tests for boundary cases.
- Measuring performance properly: medians, peak memory, a baseline on the same machine.

**Built or sharpened:**

- **Reading a specification precisely**, and turning prose rules into code that can be checked.
- **Point-in-time and event-driven thinking**: what was true *then*, for *this* person.
- **Access control and privacy by design**: deciding what may be read before reading it.
- **Idempotency**: making repeated events harmless.
- **Explainable answers**: every claim tied to a record, and every rejected record given a reason.
- **Verification beyond the grader**: differential testing against a second implementation.
- **Capacity reasoning**: working out the best possible schedule before trying to reach it.

## What I'd take into the next one

1. **Read the rules twice before writing code.** Most mistakes come from one misread word.
2. **Build the slow, obvious version first.** It is a baseline for speed and a second opinion on correctness.
3. **Cache data, not answers.** Stale answers are the easiest way to fail a live-change test.
4. **Say "I don't know" when the records don't settle it.** A null with a reason beats a confident guess.
5. **Don't stop at a perfect checker score.** Test the cases the official data doesn't include.

## Links

- [Code for both problems on GitHub](https://github.com/ZEROBYTE57/workelate-renewal)
- [Demo: are the 12 buses booked?](https://zerobyte57.github.io/workelate-renewal/)
- [Demo: will Mira catch her bus?](https://zerobyte57.github.io/workelate-renewal/mira.html)
- [[workelate|Case study on my portfolio]]

All people, companies and records in the problems are fictional, from WorkElate's participant kit.

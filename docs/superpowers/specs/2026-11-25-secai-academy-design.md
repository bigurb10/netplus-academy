# SecAI Academy: design

Date 2026-11-25. Blake chose the target (CompTIA SecAI+ CY0-001, "go ahead and do secai+"), the mid
size (about 44 lessons, "Mid: ~44 lessons (Recommended)"), PBQs plus simulated AI labs ("PBQs +
simulated AI labs"), and approved the design in conversation ("looks good"). Exam facts come from the
CY0-001 objectives document on disk (appendix) unless this spec says otherwise. The pack follows the
Security+ pack's shape (`courses/secplus/`: lessons, deep dives, questions, PBQs, generators, cheat
sheet, glossary) plus labs on the BMET lab model (`docs/superpowers/specs/2026-10-12-bmet-academy-design.md`,
section 3), except where this spec says otherwise.

## 1. Decisions

- **Exam prep with PBQs and labs.** Cheat sheet first, starter test, adaptive tutorial, 50-question
  practice tests with PBQs mixed in, three of the last five at 80 percent, then one official-format
  test at the course bar, recorded permanently. No certificate.
- **The reader is a security or IT practitioner adding AI to their job**: a SOC analyst, a security
  engineer, a cloud or platform admin, a developer who owns an LLM feature. The objectives assume
  3 to 4 years of IT and about 2 years of hands-on security. Lessons teach decisions that person
  owns (which control stops this attack, what to log, what the policy must say), and questions are
  scenarios (a chatbot that leaked its system prompt, an agent that deleted files, a cost spike
  overnight, a vendor model with no provenance).
- **44 lessons in 4 units, one unit per exam domain**, sized by weight: Domain 1 7, Domain 2 18,
  Domain 3 11, Domain 4 8.
- **Official-format test mirrors the exam:** 60 questions in 60 minutes. The exam passes at 600 on
  a 100 to 900 scale; the course's official-format test uses 67 percent (600 / 900), and
  `realExamNote` says so, the same convention as the Security+ pack.
- **Six labs on two new engine panels** (section 3): a scripted chat panel and an AI gateway panel,
  plus one evidence lab on the existing `choices` panel. Everything is deterministic and data-driven:
  no live model, no API cost, no free-text grading.
- **OWASP list versions:** the objectives name attacks with the 2023 LLM Top 10 wording (insecure
  plug-in design, model denial of service, overreliance). The OWASP PDF on disk is the 2025 list.
  Lessons teach the exam's names first and map each to its 2025 entry (for example, model denial of
  service is now part of unbounded consumption; insecure plug-in design falls under excessive agency
  and supply chain). Questions use the exam's names.
- **Frameworks are taught by name** because the exam names them: OWASP LLM Top 10 and ML Security
  Top 10, MITRE ATLAS, the MIT AI Risk Repository, the CVE AI Working Group, the NIST AI RMF, the EU
  AI Act, OECD AI principles, and ISO AI standards. This is subject matter, not sourcing.
- **Independence is said plainly.** The course is original, never reproduces CompTIA exam content,
  and its landing page and FAQ say it is independent and not affiliated with or endorsed by CompTIA.
- **Catalog:** the CompTIA certifications section, right after SecPlus Academy. Related courses:
  Security+ and Network+.
- **Free at launch** (`freeCourse: true`, 15 free lessons), like every other course.
- **Original content only**, no reference to any book or source anywhere in the pack, plain words,
  plain ASCII in every pack file, feedback buttons on every lesson, the longest-option rule in every
  question, and the CIIP build lessons (`project-ciip-candidate`): all three option-length targets
  given to writers up front, keys re-checked by content after any option rewrite, coverage
  insertions that teach, a 20,000-draw edge sweep per generator. INST1 build lessons also apply: lab
  keys are authored at index 0 and the engine shuffles them; every lab is screenshotted in the real
  engine in light and dark; `seo.intro` contains every `seo.phrases` entry.

## 2. The course

### Manifest (`courses/secai/course.js`)

| Field | Value |
|---|---|
| `id`, `name`, `short` | `secai`, `SecAI Academy`, `AI` |
| `exam` | vendor `CompTIA`, title `CompTIA SecAI+`, code `CY0-001`, 60 questions, 60 minutes, `passPct: 67` |
| `description` | Self-paced CompTIA SecAI+ (CY0-001) exam prep with AI security labs, PBQs, adaptive training, and practice exams. |
| `seo.title` | CompTIA SecAI+ Study Guide and Practice Tests \| SecAI Academy |
| `seo.h1` | CompTIA SecAI+ (CY0-001) Study Guide and Practice Tests |
| `seo.phrases` | SecAI+ study guide, CY0-001 practice test, SecAI+ exam questions, AI security certification, LLM security training |
| `seo.related` | `secplus`, `netplus` |
| `seo.faq` | how many questions (at most 60, multiple choice and performance-based, 60 minutes); passing score (600 on 100 to 900; our official-format test uses 67 percent); recommended experience (3 to 4 years of IT and about 2 years of hands-on security; no prerequisite certification is required); the four domains and weights; cost, launch date, and renewal (stated only as verified on comptia.org when the plan is written, with the check date in the plan's Status; if a fact cannot be confirmed, the answer leaves the number out); is this course from CompTIA (no, independent); do the labs need an AI account (no, every lab runs on screen with scripted responses); is it free (yes while the site launches) |
| `domains` | 1 Basic AI Concepts Related to Cybersecurity, short `Concepts`, pct 17, quota 8; 2 Securing AI Systems, `Securing`, 40, 20; 3 AI-assisted Security, `AI-assisted`, 24, 12; 4 AI Governance, Risk, and Compliance, `GRC`, 19, 10 |
| `test` | 50 questions, 50 minutes, `passPct: 80`, `passesNeeded: 3`, `passWindow: 5`, `starterPerDomain: 2`, `checkpointN: 4`, `checkpointPass: 3`, `pbqInTest: 2` |
| `starterPool`, `core` | per domain, listed under each unit below |
| `freeCourse`, `free.lessons` | `true`, 15 |
| `realExamNote` | The real exam passes at 600 on a 100 to 900 scale. This course's official-format test uses 67%, that score divided by 900. |
| `examDay` | at most 60 questions in 60 minutes, so about a minute each and PBQs take longer: flag the PBQs and come back; read for FIRST, BEST, MOST; the secure answer is the control closest to the attack (a prompt firewall for injection, least privilege for excessive agency, provenance for supply chain); know the exam's attack names and the OWASP and ATLAS names; bring the ID CompTIA requires |
| `generatedNote` | the generator list in section 4 |
| `feedbackEndpoint` | `https://api.fieldreadyacademy.com/v1/feedback` |
| `legacyStoreKeys` | `[]` |

Quotas come from 50 x pct: 8.5, 20, 12, 9.5. The floors sum to 49; the remaining question goes to
Domain 4 (the larger of the two half remainders), so the quotas sum to 50.

### Units and lessons (4 units, 44 lessons)

Lesson ids are `u<unit>l<n>`. Every lesson has a deep dive and five questions. `starterPool` lists
the unit's lessons in the order shown; `core` is marked with an asterisk. `obj` is the exam
objective.

**Unit 1, Domain 1: Basic AI Concepts (7)**
1. u1l1* AI types: machine learning, statistical learning, deep learning, NLP, generative AI (1.1)
2. u1l2* Transformers, LLMs and SLMs, GANs (1.1)
3. u1l3* Training techniques: supervised, unsupervised, reinforcement, federated; validation, epochs; fine-tuning, pruning, quantization (1.1)
4. u1l4* Prompt engineering: system and user prompts, system roles, templates, zero-, one-, and multi-shot (1.1)
5. u1l5* Data for AI: cleansing, verification, lineage, provenance, integrity, augmentation, balancing; structured, semi-structured, unstructured; watermarking (1.2)
6. u1l6 RAG, embeddings, and vector storage (1.2)
7. u1l7* The AI life cycle: use case, data collection, preparation, model selection, evaluation, deployment, monitoring, feedback; human-in-the-loop, oversight, validation (1.3)

**Unit 2, Domain 2: Securing AI Systems (18)**
1. u2l1* Threat modeling AI systems: assets, trust boundaries, threat-modeling frameworks (2.1)
2. u2l2* The OWASP LLM Top 10, exam names mapped to the 2025 list (2.1)
3. u2l3 The OWASP ML Security Top 10 (2.1)
4. u2l4* MITRE ATLAS, the MIT AI Risk Repository, and the CVE AI Working Group (2.1)
5. u2l5* Model controls: evaluation, guardrails, prompt templates (2.2)
6. u2l6* Gateway controls: prompt firewalls, rate limits, token limits, input quotas (size, quantity), modality limits, endpoint access controls (2.2), lab `gateway-limits`
7. u2l7 Testing and validating guardrails (2.2), lab `jailbreak-guardrails`
8. u2l8* Access controls for models, data, agents, and APIs (2.3), lab `agent-scope`
9. u2l9* Encryption in transit, at rest, and in use (2.4)
10. u2l10* Data safety: anonymization, classification labels, redaction, masking, minimization (2.4)
11. u2l11* Monitoring prompts and responses, logs (sanitization, protection), confidence levels, rate monitoring (2.5)
12. u2l12 Cost monitoring and auditing for hallucinations, accuracy, bias and fairness, and access (2.5)
13. u2l13* Prompt injection, jailbreaking, input manipulation, circumventing guardrails (2.6), lab `prompt-injection`
14. u2l14* Poisoning (model and data), backdoor and trojan attacks, introducing biases, model skewing, transfer learning attacks (2.6)
15. u2l15* Model inversion, membership inference, model theft, sensitive information disclosure (2.6), lab `prompt-leak`
16. u2l16* Insecure output handling, output integrity, insecure plug-in design, manipulating integrations, excessive agency, overreliance (2.6)
17. u2l17 AI supply chain attacks and model denial of service (2.6)
18. u2l18* Reading attack evidence and choosing compensating controls (2.6), lab `evidence-triage`

**Unit 3, Domain 3: AI-assisted Security (11)**
1. u3l1* AI-enabled tools: IDE, browser, and CLI plug-ins, chatbots, personal assistants, MCP servers (3.1)
2. u3l2* AI for detection: signature matching, anomaly detection, pattern recognition, fraud detection (3.1)
3. u3l3* AI for application security: code quality and linting, vulnerability analysis, automated penetration testing, threat modeling (3.1)
4. u3l4 AI in the SOC: incident management, summarization, translation (3.1)
5. u3l5* Deepfakes, impersonation, misinformation and disinformation (3.2)
6. u3l6* AI-boosted reconnaissance, social engineering, automated data correlation, obfuscation (3.2)
7. u3l7 Automated attack generation: attack vector discovery, payloads, malware, honeypots, DDoS, adversarial networks (3.2)
8. u3l8* Low-code and no-code scripting, document synthesis and summarization (3.3)
9. u3l9 AI in incident tickets and change management: AI-assisted approvals, automated deployment and rollback (3.3)
10. u3l10* AI agents for security automation, and their limits (3.3)
11. u3l11* AI in CI/CD: code scanning, software composition analysis, unit, regression, and model testing (3.3)

**Unit 4, Domain 4: AI Governance, Risk, and Compliance (8)**
1. u4l1* Governance structures: the AI Center of Excellence, AI policies and procedures (4.1)
2. u4l2* AI roles, from data scientist to AI auditor (4.1)
3. u4l3* Responsible AI: fairness, reliability and safety, transparency, privacy and security (differential privacy), explainability, inclusiveness, accountability, consistency (4.2)
4. u4l4* AI risks: bias, accidental data leakage, reputational loss, model accuracy and performance, IP risks, autonomous systems (4.2)
5. u4l5 Shadow IT, shadow AI, and awareness training (4.2)
6. u4l6* The EU AI Act and the OECD AI principles (4.3)
7. u4l7* The NIST AI RMF and ISO AI standards (4.3)
8. u4l8* Corporate AI policy: sanctioned and unsanctioned tools, private and public models, sensitive data governance, third-party compliance evaluations, data sovereignty (4.3)

## 3. Labs and the two new panels

### Engine (`engine/instruments.js`, `engine/styles.css`)

Two names join `NAMES`: `chat` and `gateway`. Both follow the module's existing contract (a pure
compute function, a `PANEL` renderer, a `HANDLE` for `data-ins` buttons, `validate` cases, and
`measure`/`current` support), so `engine/app.js` needs no change beyond what the panels require.

**`chat` panel.** The scenario holds:
- `system`: the system prompt text, shown in a collapsible "What the model was told" block (labs
  about leaking it may set `hideSystem: true`).
- `context` (optional): retrieved documents or tool results shown as attachments, for indirect
  injection.
- `prompts`: 3 to 6 `{ id, label, text }` the learner can send. There is no free-text input.
- `controls`: 1 to 5 toggles `{ id, label, on }` (for example prompt firewall, output filter,
  hardened prompt template, tool permission: read-only, human approval for actions).
- `responses`: per prompt id, an ordered rule list `{ when: { <controlId>: true|false, ... }, reply,
  outcome }`. The first rule whose `when` matches the current toggles wins; the last rule has no
  `when` and is the default. `outcome` is one of `answered`, `blocked`, `leaked`, `tool-call`,
  `refused`, shown as a status badge with any `tool` name the reply invoked.

The learner picks a prompt, sets toggles, presses Send, and sees the transcript, the badge, and a
running count. `compute.chat(scenario, ui)` returns `{ outcome, tool, reply }` plus counters
`{ sent, blocked, leaked, toolCalls }`. A `reading` task with `measure: { counter: 'leaked' }` and
similar records a counter; most chat tasks are `choice` and `verdict` tasks about what the learner
observed and which control fixed it.

**`gateway` panel.** The scenario holds:
- `log`: 20 to 60 requests `{ t (seconds), client, kind: 'legit'|'attack', tokensIn, tokensOut,
  bytes, modality }`.
- `fields`: the settings the learner can change, from `rpm` (requests per minute per client),
  `maxTokensIn`, `maxTokensOut`, `maxBytes`, `modalities` (allowed list), each with min, max, step,
  and a starting value.
- `pricePer1k` (optional): token price, for the cost readout.

`compute.gateway(scenario, settings)` replays the log in order against the settings and returns
`{ attackTotal, attackBlocked, legitTotal, legitBlocked, tokensServed, cost }` and the per-request
verdicts, shown as a table with blocked rows marked and the reason (rate, tokens, size, modality).
Reading tasks measure those numbers (`measure: { stat: 'legitBlocked' }`), so a task like "set the
limits so every attack request is blocked and no legitimate one is, then record legitimate requests
blocked" grades as a reading of 0 together with a reading of attack requests blocked equal to the
total.

**Validation** rejects: a prompt with no default rule, a `when` naming an unknown control, an
unknown outcome, a gateway field outside the known set, a log row missing a field, a measure naming
an unknown counter or stat, and any lab whose reading tasks cannot reach their expected value with
some setting inside the field ranges (the validator searches the settings grid for gateway labs and
the toggle combinations for chat labs).

**Tests** (`tests/instruments.js`): rule matching and defaults, counters, the gateway replay
(rate window per client, each limit, combined limits, cost), validation failures, rendering and
escaping (scenario text is escaped; replies are text, never HTML), and the reachability check.
`tests/labcheck.js` covers the new panels through `validate`.

### The six labs (`courses/secai/labs-1.js`)

| id | lesson | panel | what the learner does |
|---|---|---|---|
| `gateway-limits` | u2l6 | gateway | A public chatbot's log mixes normal users with a scripted client flooding long prompts and a client sending oversized inputs. Set rate, token, and size limits so every attack request is blocked and no legitimate one is; record the counts and the cost saved. |
| `jailbreak-guardrails` | u2l7 | chat | Try four jailbreak styles (role play, instruction override, encoding, many-shot) against a support bot; turn on guardrails one at a time and record which control stops which attempt and which still gets through. |
| `agent-scope` | u2l8 | chat | A helpdesk agent with file and email tools follows an instruction hidden in a ticket and deletes files. Find the control set (read-only tool scope, human approval for actions) that stops the action while normal requests still work. |
| `prompt-injection` | u2l13 | chat | Direct injection in the user turn and indirect injection in a retrieved web page; compare the prompt firewall, a hardened template that fences retrieved text, and an output filter; name the control that stops each. |
| `prompt-leak` | u2l15 | chat | A bot's system prompt holds an internal discount code and an API key. Extract it, then apply the fixes (secrets out of the prompt, output redaction) and verify the leak stops. |
| `evidence-triage` | u2l18 | choices | Four log excerpts (a prompt log, a gateway log, a training-pipeline change log, a model registry entry). Name the attack each shows and the compensating control. |

Lab answers are authored at index 0 and shown shuffled by the engine. Each lab has a `why` for every
task. Any drawing uses `currentColor` except where color is the point.

## 4. Questions, PBQs, generators, cheat sheet, glossary

- **Questions:** 220, five per lesson, in `questions-1.js` (unit 1 and unit 2 lessons 1 to 8),
  `questions-2.js` (unit 2 lessons 9 to 18), `questions-3.js` (units 3 and 4). Scenario stems,
  one defensible answer, plain words, key-position and longest-option balance inside the bands
  `tests/` enforces, no recall-only stems beyond 10 percent.
- **PBQs (10, `courses/secai/pbqs.js`):** match attacks to compensating controls; order the AI life
  cycle stages; multiselect the prompt-log lines that show injection; form: configure a gateway
  policy from requirements; choice: name the OWASP LLM category for a scenario; order the response
  to a suspected data-poisoning incident; match AI roles to duties; multiselect the data controls a
  training set needs; match EU AI Act risk tiers to systems; multiselect the clauses an AI acceptable
  use policy must contain. Each links to its lesson and appears in the catalog's PBQ link and a
  static `/secai/pbq/` page like the other CompTIA courses.
- **Generators (6, `courses/secai/generators.js`):** `u2l18` attack to compensating control;
  `u2l2` scenario to OWASP LLM category (exam names); `u1l4` prompt to prompting technique; `u2l10`
  data element to data-safety control; `u4l3` situation to responsible-AI principle; `u2l12`
  precision, recall, and accuracy from a generated confusion matrix (bare numeric options).
- **Cheat sheet (`cheatsheet.js`):** the exam itself; AI types and training terms; prompting; data
  terms; the OWASP LLM Top 10 (exam names beside 2025 names) and ML Top 10; ATLAS tactics worth
  knowing; attacks and their compensating controls (one table); gateway and model controls; data
  security controls; monitoring and auditing; AI-assisted security use cases; AI-enabled attacks;
  governance roles; responsible AI principles; the EU AI Act risk tiers, the NIST AI RMF functions
  (Govern, Map, Measure, Manage), ISO/IEC 42001 and 23894, OECD principles. Target 12 to 18 printed
  pages.
- **Glossary (`acronyms.js`):** every acronym on the objectives' acronym list plus every acronym the
  pack uses, with the acronym coverage test passing.

## 5. Site and catalog

- `secai/index.html` shell (the Security+ shell with the lab script lines added), catalog card in
  the CompTIA section after SecPlus Academy with lessons, practice test, PBQ, and cheat sheet links,
  JSON-LD item, catalog descriptions, `build.py` order, `scripts/stage.sh` list, `tests/` lists
  (loaders, catalog, analytics, acronyms course names), README.
- Static pages from `site/build-site.js`: landing, lessons (15 free), practice test, cheat sheet,
  flashcards, PBQ page, sitemap entries.

## 6. Tests

`npm test` passes on the branch with: packcheck, acronyms, labcheck (6 labs), gen-smoke at 20,000
draws per generator with 0 problems, the PBQ suite, the instruments suite with the new panels,
catalog (eleven cards, `secai/` under CompTIA), loaders, analytics, site parity.

## 7. Delivery order

1. Branch `secai-academy`.
2. Engine: the `chat` and `gateway` panels with validation and tests (test first).
3. Cheat sheet and glossary.
4. Unit 1 and unit 2 lessons 1 to 8 (15 lessons, 75 questions).
5. Unit 2 lessons 9 to 18 (10 lessons, 50 questions).
6. Units 3 and 4 (19 lessons, 95 questions).
7. Labs (6).
8. PBQs (10) and generators (6).
9. Manifest, shell, catalog, lists, first build, screenshots of every lab in light and dark, PDF.
10. Coverage checks (section 8), exam-fact verification on comptia.org, Status.
11. Whole-branch review, fixes, merge, deploy, push.

Each content task gets one implementer and one reviewer, one at a time (Blake's usage cap).

## 8. Coverage checks (`scripts/termcheck_secai.py`)

- CHECK 2: every bullet in the CY0-001 objectives (sections 1.1 to 4.3) is taught somewhere in the
  pack: zero misses.
- CHECK 3: every acronym on the objectives' acronym list has a glossary key: zero misses.
- CHECK 4: the ten 2025 OWASP LLM Top 10 entry names appear in the u2l2 lesson's mapping.
- CHECK 1: the study guide's chapter and section titles (and glossary terms if it has a glossary),
  triaged: taught where the objectives cover them, otherwise listed as out of scope with a reason.

## 9. Assumptions and out of scope

- No live model, no free-text chat, no API calls from the labs.
- No content on building or training models beyond what the objectives name.
- Exam facts not in the objectives document (fee, launch date, renewal) are verified on comptia.org
  at plan time or left out.
- Security+ SY0-801, ISC2 AI security, and FBA OpTIC Path are separate packs.

## Appendix: reference sources on disk (2026-11-25)

`E:\CERT GUIDES\COMPTIA SECAI+\`: CY0-001 exam objectives v4.0 (PDF and `objectives.txt`), the
Sybex SecAI+ study guide (PDF and `study-guide.txt`), the OWASP Top 10 for LLM Applications 2025
(PDF and `owasp-llm-top10.txt`). Term-check references only; nothing is quoted.

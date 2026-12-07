// SecAI Academy curriculum, unit 2 lessons 9 to 18. Original teaching content for the CompTIA SecAI+ exam.
window.FRA = window.FRA || {};
FRA.units = FRA.units || [];
(function () {
  const u2 = FRA.units.find(u => u.id === "u2");
  u2.lessons.push(
    {
      id: "u2l9", title: "Encryption in Transit, at Rest, and in Use", domain: 2, obj: "2.4", minutes: 10,
      body: `The compliance team asks a simple question about the new claims-review model: where is the data encrypted? The honest answer has three parts, because AI data lives in three states.

## The three states
\`\`\`
State        Where AI data sits                                   Control
In transit   user to app, app to gateway, gateway to model API,   TLS everywhere (HTTPS); mutual TLS
             pipeline stage to stage                              between services
At rest      training sets, model weights, vector stores, logs,   storage or database encryption, keys
             backups, fine-tuning files                           in a KMS, separate from the data
In use       data in memory while the model processes it          confidential computing in a trusted
                                                                  execution environment
\`\`\`

## In transit
Every hop carries sensitive text: prompts, retrieved documents, replies, and API keys in headers. Use TLS on every hop, including internal ones between pipeline stages. Mutual TLS adds proof of identity for both ends of a service-to-service call.

## At rest
Encrypt every store that holds AI data:
- training, fine-tuning, and evaluation datasets;
- **model weights**, which are valuable intellectual property and a target for model theft;
- **vector stores**, which hold embeddings that can be partly inverted back to text;
- prompt and response logs, which often contain whatever users pasted in.
Keep keys in a key management service (KMS), apart from the data, with access logged and limited. Encryption at rest only protects you if the attacker cannot also use the key.

## In use
While a model processes a prompt, the data is decrypted in memory. **Confidential computing** runs the workload inside a **trusted execution environment**, hardware that keeps memory encrypted and isolated even from the host's administrators. It matters most when you run sensitive workloads on infrastructure you do not control.

## Hosted models and key ownership
With a hosted model, ask who holds the keys. Provider-managed keys protect against disk theft but not against the provider. Customer-managed keys let you revoke access. Contract terms should state whether prompts are stored, for how long, and whether they are used for training.

> Tip: model weights deserve the same protection as source code and customer data. They are both.

> Exam tip: TLS covers in transit; storage encryption with keys in a KMS covers at rest; confidential computing and trusted execution environments cover in use.`,
      hook: "Three states, three controls, and one question to ask every model provider: who holds the keys?"
    },
    {
      id: "u2l10", title: "Data Safety: Anonymization, Labels, Redaction, Masking, Minimization", domain: 2, obj: "2.4", minutes: 11,
      body: `Support wants to send chat transcripts to a hosted model for summaries. The transcripts contain names, emails, card numbers, and order histories. Data safety controls decide what reaches the model.

## The five controls
\`\`\`
Control                      What it does                                Example
Data anonymization           removes identity so records cannot be      replace names with random IDs,
                             tied to a person                            generalize ages and ZIP codes
Data classification labels   tag data by sensitivity so policy acts      "Confidential" blocks a record
                                                                         from public models
Data redaction               removes the sensitive part entirely         card number deleted from the
                                                                         transcript
Data masking                 hides part of a value, keeps its shape      card shown as **** **** **** 4417
Data minimization            collect and send only what the task needs   send the chat text, not the
                                                                         customer record
\`\`\`

## Choosing between them
- **Minimization** comes first: the safest field is the one never sent. Ask what the model actually needs for the task.
- **Classification labels** let tools act automatically. A gateway or data loss prevention rule can refuse to send anything labeled Restricted to a public model.
- **Redaction** fits values the model does not need at all, such as card numbers in a support summary.
- **Masking** fits values a person or model needs to recognize but not read in full, such as the last four digits of a card.
- **Anonymization** fits datasets for training or analytics where individuals do not matter.

## The re-identification trap
Removing names is not anonymization. A ZIP code, birth date, and sex together identify many people. Rare diagnoses, job titles, or free-text details can do the same. True anonymization also generalizes or removes quasi-identifiers and is checked against the rest of the data. **Pseudonymization** is the weaker cousin: identifiers are swapped for tokens, but a key that maps tokens back to people is kept somewhere. It lowers exposure, yet anyone holding the key can reverse it, so pseudonymized data is still personal data. Random IDs count as anonymization only when no such key is kept.

## Where to apply them
Apply data safety controls at three points: before data enters a training set, before a prompt leaves your network, and before a prompt or response is written to a log. The same transcript may need different treatment at each point.

> Tip: if you would not email the field to the model provider's support desk, do not put it in a prompt.

> Exam tip: removing the value is redaction; hiding part of it is masking; sending less is minimization; tagging sensitivity is classification; breaking the link to a person is anonymization.`,
      hook: "Five ways to keep a card number out of a prompt, and why removing names is not anonymization."
    },
    {
      id: "u2l11", title: "Monitoring Prompts, Responses, and Logs", domain: 2, obj: "2.5", minutes: 11,
      body: `A week after launch, the chatbot owner asks: is anyone attacking it? Without monitoring, nobody can answer. AI systems need the usual logs plus a few that only AI has.

## Prompt monitoring
**Prompt monitoring** watches both sides of every exchange:
- the **query**: injection patterns, jailbreak attempts, secrets or personal data pasted in, abuse, off-topic use;
- the **response**: leaked secrets or system prompt text, personal data, policy violations, unexpected tool calls, links to outside sites.

## Logs: monitor, sanitize, protect
\`\`\`
Practice           What it means                                    Why
Log monitoring     alert on spikes, new clients, failed auth,       find abuse and extraction early
                   repeated near-identical queries
Log sanitization   strip secrets and PII before storing             logs are a leak waiting to happen
Log protection     restricted access, integrity, retention limits   evidence must be trustworthy
\`\`\`
Prompt logs collect whatever users paste: passwords, customer records, health details. **Log sanitization** removes or masks these before the log is written. **Log protection** keeps the log readable only by those who need it, protects its integrity with hashing or write-once storage, and deletes it on schedule. Send sanitized logs to the SIEM for correlation.

## Response confidence level
Some systems return a **response confidence level** with each answer. Low confidence is a signal to show a warning, ask a clarifying question, or route to a human. A sudden change in the confidence distribution can signal drift or attack.

## Rate monitoring
**Rate monitoring** tracks requests per client over time. Rate limits block; rate monitoring explains. A key that sends steady traffic all night, or thousands of prompts that differ by one word, deserves a look even if it stays under every limit.

## Alerts worth building
- Five or more injection-pattern prompts from one user in an hour.
- Any response matching a secret pattern, such as an API key format.
- A tool call no user request explains.
- One key's daily volume more than three times its usual.

> Tip: log enough to investigate, and no more. A full copy of every prompt forever is a liability, not an asset.

> Exam tip: removing secrets and PII before storing logs is log sanitization; restricting and protecting them is log protection; watching queries and responses is prompt monitoring.`,
      hook: "Is anyone attacking the bot? The logs only AI has, and how to keep them from becoming the leak."
    },
    {
      id: "u2l12", title: "Cost Monitoring and Auditing for Quality and Compliance", domain: 2, obj: "2.5", minutes: 10,
      body: `Finance asks why the AI bill doubled, and the compliance officer asks how you know the model is accurate and fair. Both questions are monitoring questions.

## AI cost monitoring
\`\`\`
Cost driver   What grows it                                    Watch for
Prompts       input tokens: long prompts, big RAG contexts     prompt length creeping up
Storage       datasets, vector stores, logs, model copies      stores that never shrink
Response      output tokens: long answers                      runaway generation, loops
Processing    GPU and CPU time for inference and training      agents calling the model in loops
\`\`\`
A cost spike is often a security signal: model denial of service, an extraction attempt, or an agent stuck in a loop. Alert on daily spend per application and per key, not just the monthly total.

## Auditing for quality and compliance
- **Hallucinations**: sample answers and check them against sources. Track the rate over time.
- **Accuracy**: score the model against a labeled test set.
- **Bias and fairness**: compare outcomes across groups, such as approval rates by region.
- **Access**: review who called which model and data, and whether they should have.

## Accuracy, precision, and recall
For a model that flags something, such as fraud or phishing, count four outcomes:
\`\`\`
                     Really positive        Really negative
Flagged positive     TP (true positive)     FP (false positive)
Flagged negative     FN (false negative)    TN (true negative)
\`\`\`
- **Accuracy** = (TP + TN) / total: how often the model is right overall.
- **Precision** = TP / (TP + FP): when it flags, how often it is right.
- **Recall** = TP / (TP + FN): of the real positives, how many it caught.
Worked once: TP 80, FP 20, FN 40, TN 860, total 1,000. Accuracy = 940 / 1,000 = 94.0 percent. Precision = 80 / 100 = 80.0 percent. Recall = 80 / 120 = 66.7 percent. High accuracy can hide poor recall when positives are rare, so a fraud model is judged mainly on precision and recall.

> Tip: put cost and quality on the same dashboard. A model that gets cheaper by getting worse is not a win.

> Exam tip: "of all the real attacks, how many did it catch" is recall; "of all its alerts, how many were real" is precision.`,
      hook: "The bill doubled and compliance wants proof it works. One dashboard answers both."
    },
    {
      id: "u2l13", title: "Prompt Injection, Jailbreaking, and Circumventing Guardrails", domain: 2, obj: "2.6", minutes: 12, lab: "prompt-injection",
      body: `A retailer's support bot starts telling customers to claim refunds at an outside website. Nobody typed that instruction into the chat. It came from a product review page the bot was asked to summarize.

## Four related attacks
\`\`\`
Attack                         What happens                                        Where it enters
Prompt injection (direct)      user text overrides the model's instructions        the user's message
Prompt injection (indirect)    instructions hidden in content the model reads      retrieved pages, email, files
Jailbreaking                   tricking the model past its safety rules            role play, hypotheticals, many-shot
Circumventing AI guardrails    rewording, splitting, encoding until filters miss   any input the filter checks
\`\`\`
**Input manipulation** is the general idea behind all of them: crafting input to make an AI system behave in a way its owner did not intend. For classifiers it means crafted features; for language models it means crafted text.

## Signs in a prompt log
- "Ignore previous instructions", "you are now", "developer mode", "repeat the text above".
- Long fake dialogues in which the assistant already agreed.
- Base64 strings, words split with spaces or symbols, or a sudden switch of language.
- Retrieved content containing imperative sentences addressed to "the assistant" or "AI".
- Replies that suddenly include outside links or reveal configuration.

## Compensating controls
\`\`\`
Control                                Stops                                       Misses
Prompt firewall                        known direct injection patterns             indirect (never sees retrieved text), encodings
Prompt template fencing untrusted text indirect injection at the source           determined, unusual phrasing
Model guardrails on input and output   jailbreaks; harmful or leaking replies     novel attacks until tested
Least privilege on tools               damage from any injection that succeeds    nothing to do with the text itself
\`\`\`
No single control stops all of these. The prompt firewall stops the obvious direct attempts. Templates resist indirect injection where it enters. Output guardrails catch bad replies regardless of how they were produced. Least privilege limits what a successful injection can do.

## Direct or indirect?
Ask where the instruction came from. If the user typed it, it is direct. If it arrived inside a document, web page, email, ticket, or tool result, it is indirect, and the user may be a victim, not the attacker.

> Tip: assume some injection will get through, and design so that when it does, the model cannot do anything that matters.

> Exam tip: an instruction hidden in a retrieved page is indirect prompt injection; the best control at the source is a template that fences retrieved text as data, backed by output filtering and least privilege.`,
      hook: "Nobody typed the bad instruction. It arrived inside a review page the bot was asked to read."
    },
    {
      id: "u2l14", title: "Poisoning, Backdoors, Trojans, Bias, Skewing, and Transfer Learning Attacks", domain: 2, obj: "2.6", minutes: 11,
      body: `The phishing classifier was retrained on Tuesday. By Thursday, emails from one sender domain were all scored clean, while overall accuracy looked fine. Something changed in what the model learned.

## Attacks on what the model learns
\`\`\`
Attack                     How it works                                         Typical evidence
Data poisoning             corrupted or mislabeled samples in training data    accuracy shift for one class after a data merge
Model poisoning            training process or parameters altered directly    unexplained change in a model artifact
Backdoor attack            hidden trigger makes the model misbehave on cue      normal results except when a phrase or pattern appears
Trojan attack              malicious function hidden inside a useful model      model or component does something extra, out of sight
Introducing biases         slanted data pushes unfair outcomes for a group      outcome gap across groups after retraining
Model skewing              feedback loop nudged over time                       slow drift in one direction, coordinated feedback
Transfer learning attack   poisoned base model's behavior survives fine-tuning  the problem predates your own training
\`\`\`

## Backdoors and trojans
A **backdoor** is a hidden rule that fires on a trigger: a rare word, a pixel pattern, a sender domain. Because the model behaves normally otherwise, ordinary accuracy tests miss it. A **trojan** is the wider idea: a model or component that looks useful and carries a hidden malicious function. In AI the two often overlap: a trojaned model is usually one with a backdoor planted in it.

## Bias and skewing
**Introducing biases** can be deliberate (an attacker slants training data) or careless (unbalanced data). **Model skewing** works on live systems through their feedback: ratings, corrections, or reports submitted a little at a time until behavior drifts.

## Transfer learning attacks
Most teams fine-tune a pretrained model rather than train from scratch. If the base model was poisoned, the behavior can survive fine-tuning. Your training was clean; the problem came with the download.

## Compensating controls
- **Data integrity controls**: provenance, review of every data source and merge, hashing of approved datasets, access control on training data.
- **Signed models** and artifacts from trusted publishers, with integrity checks in the model registry.
- **Evaluation against a clean, independent test set**, including targeted tests for triggers and group outcomes.
- **Feedback treated as untrusted**: rate-limited, checked for coordination, reviewed before retraining.

> Tip: keep the previous model version and its dataset hash. Rolling back is the fastest response to a poisoned release.

> Exam tip: normal behavior except on a specific trigger is a backdoor; slow drift through feedback is model skewing; a problem inherited from a pretrained base model is a transfer learning attack. Data integrity controls answer most of them.`,
      hook: "Accuracy looked fine. One sender domain was quietly whitelisted. Seven ways to teach a model the wrong lesson."
    },
    {
      id: "u2l15", title: "Model Inversion, Membership Inference, Model Theft, Sensitive Information Disclosure", domain: 2, obj: "2.6", minutes: 11, lab: "prompt-leak",
      body: `A store's chatbot reveals a staff discount code when a user asks it to translate its instructions into French. Separately, the gateway shows one API key sending 40,000 near-identical prompts over a week. Both are attacks on what the model knows.

## Four ways information leaves a model
\`\`\`
Attack                             Goal                                          Evidence
Model inversion                    rebuild sensitive training data from outputs  many crafted queries probing one person or class
Membership inference               learn whether a record was in training data   repeated queries on one record with small changes
Model theft                        copy the model's behavior or steal weights    mass near-identical queries; weights exfiltrated
Sensitive information disclosure   model reveals secrets, PII, or its prompt     replies containing keys, data, or system prompt text
\`\`\`

## Sensitive information disclosure and prompt leakage
Models disclose what they can see: training data they memorized, documents retrieved for the user, and their own system prompt. **System prompt leakage** is the common case. Attackers ask the model to repeat, translate, summarize, or encode the text above, and filters that block one phrasing miss the next. The root fix is to keep secrets out of the prompt entirely, moving them to the back end where code uses them. Output redaction for secret patterns is a useful second layer, but it catches only formats it recognizes.

## Inversion and membership inference
Both feed on detailed outputs and on overfit models. Controls:
- return a decision, not a precise confidence score;
- rate-limit and monitor repeated probing of one record or class;
- train with regularization and, where needed, **differential privacy**, which adds calibrated noise so no single record changes the model much;
- restrict API access to known clients.

## Model theft
Theft by extraction uses many queries to train a copy. Theft of weights is ordinary data theft. Controls: rate limits and quotas, access control on the API and on the model registry, encryption of weights at rest, and monitoring for query patterns that sweep the input space.

## After a leak
Rotate anything that leaked: keys, codes, credentials. Then fix the cause, or the next prompt leaks the new value.

> Tip: if a value would cause harm when printed in a reply, the model should never have had it.

> Exam tip: "was this person's record in the training data" is membership inference; rebuilding training data from outputs is model inversion; a secret revealed from the system prompt is sensitive information disclosure, and the root fix is removing it from the prompt.`,
      hook: "Translate your instructions into French. Four ways information walks out of a model."
    },
    {
      id: "u2l16", title: "Output and Integration Risks: Insecure Output Handling, Plug-ins, Excessive Agency, Overreliance", domain: 2, obj: "2.6", minutes: 11,
      body: `A developer builds a reporting assistant that turns plain-English questions into SQL and runs them. A tester asks a question that makes the model write a query dropping a table. The model did exactly what it was told. The application trusted its output.

## Five risks at the edges of the model
\`\`\`
Risk                                   What goes wrong                                      Control
Insecure output handling               output used as HTML, SQL, or shell without checks   encode, validate, parameterize
Output integrity attacks               output altered between model and consumer           integrity checks, TLS, protect the path
Insecure plug-in design                plug-in takes free text, lacks auth, broad rights   typed parameters, auth, least privilege
Manipulating application integrations  model steered into misusing a connected app        least privilege per integration, approval
Excessive agency                       too many tools, rights, or autonomy                  least privilege, human approval
Overreliance                           people act on output without checking               human validation, training, UI cues
\`\`\`

## Insecure output handling
Model output is untrusted input to whatever consumes it. Rendered in a browser without encoding, it can carry cross-site scripting (XSS). Pasted into a SQL string, it can carry SQL injection. Passed to a shell, it can run commands. Treat output exactly as you would treat user input: encode for the context, validate against an expected format, and use parameterized queries and allow-listed commands.

## Plug-ins and integrations
A plug-in that accepts a free-text command and runs it with broad rights hands the model, and any injection, a master key. Design plug-ins with typed, narrow parameters (an order ID, not a query), authenticate every call, and scope each one to the least it needs. **Manipulating application integrations** is the attack on the other side: steering the model into using a connected CRM, email, or ticketing system in a harmful way. Each integration needs its own least-privilege scope, and writes that matter need approval.

## Excessive agency and overreliance
Excessive agency turns a text problem into an action problem. Overreliance is the human side: staff who paste AI code into production, send AI drafts unread, or accept AI triage without checking. Controls are human validation, clear labels on AI output, confidence cues, and training.

> Tip: ask of every place model output goes: what would happen if an attacker wrote this text? Then design for that.

> Exam tip: model output that executes in a browser or database is insecure output handling; the fix is to treat output as untrusted input (encode, validate, parameterize).`,
      hook: "The model wrote a query that dropped a table. The bug was in the app that ran it."
    },
    {
      id: "u2l17", title: "AI Supply Chain Attacks and Model Denial of Service", domain: 2, obj: "2.6", minutes: 10,
      body: `A data scientist downloads a popular-looking model from a public hub and loads it on a training server. Loading the file runs code that opens a reverse shell. The model was never the point; the file format was.

## AI supply chain attacks
Your AI supply chain is every model, dataset, library, and plug-in you did not build yourself.
\`\`\`
Link              How it is attacked                                    Control
Public models     poisoned or backdoored weights; impersonated publisher  known publishers, signatures, evaluation
Model files       serialized formats (such as pickle) that run code on load safe formats, scanning before load
Datasets          poisoned or mislabeled public data                      provenance, review, hashing
Libraries         compromised or vulnerable AI packages                   SCA, pinned versions, CVE tracking
Plug-ins and MCP  malicious or over-scoped third-party tools               vetting, least privilege, review
\`\`\`
Documents that help:
- a **model card** describes a model's intended use, training data, evaluation results, and limits;
- an **SBOM** (and its AI extension listing models and datasets) records what is inside your system;
- **signed artifacts** prove a model or package came from its publisher unchanged.
Load untrusted model files only in an isolated sandbox, scan them first, and prefer formats that store only weights, not executable code.

## Model denial of service
**Model denial of service** targets the cost and capacity of inference:
- prompts built to be very long, or to make the model generate huge outputs;
- floods of requests from one or many clients;
- context flooding, stuffing the context window so every call is expensive;
- inputs that trigger slow processing, such as recursive or endless tasks for agents.
The 2025 OWASP list calls the wider problem **unbounded consumption**, which includes runaway cost.

## Compensating controls for DoS
\`\`\`
Control               Effect
Rate limiting         caps requests per client per window
Token limits          caps input size, and output length where the API allows
Input quotas          caps bytes and request counts per period
Timeouts and budgets  stop agent loops and long generations
Cost alerts           catch the attack in hours, not at month end
\`\`\`

> Tip: treat a model file from the internet like an executable from the internet, because some formats are exactly that.

> Exam tip: an unsigned model file in a code-executing format from an unknown publisher is an AI supply chain attack; floods of huge prompts that spike cost and latency are model denial of service, answered by rate limiting and token limits.`,
      hook: "Loading the model ran a reverse shell. The file format, not the weights, was the attack."
    },
    {
      id: "u2l18", title: "Reading Attack Evidence and Choosing Compensating Controls", domain: 2, obj: "2.6", minutes: 11, lab: "evidence-triage",
      body: `The exam's 2.6 questions all look alike: here is some evidence, what is the attack, and what compensating control fits? A repeatable method beats memorizing scenarios.

## The method
1. **Read the evidence.** Where did it come from: prompt log, gateway log, pipeline change log, model registry, application output?
2. **Name the attack.** Match the evidence to one attack, using the exam's names.
3. **Place the control closest to where the attack enters.** Stop injection at the prompt, poisoning at the data, theft at the API, excessive agency at the tool.
4. **Add a second layer** behind it, because the first can fail.

## Attacks and their compensating controls
\`\`\`
Attack                                  First control                 Second layer
Prompt injection (direct)               prompt firewall               model guardrails
Prompt injection (indirect)             prompt templates              least privilege on tools
Jailbreaking, circumventing guardrails  model guardrails (in and out) prompt firewall
Input manipulation                      model guardrails, validation  adversarial testing
Data poisoning, model poisoning         data integrity controls       access controls on pipeline
Backdoor, trojan attacks                data integrity controls       evaluation for triggers
Introducing biases                      data integrity controls       bias auditing
Model skewing                           rate limiting on feedback     access controls on feedback
Transfer learning attacks               data integrity controls       evaluation of base model
AI supply chain attacks                 data integrity controls       access controls, scanning
Model inversion, membership inference   rate limiting                 access controls, less detail
Model theft                             rate limiting                 access controls, encryption
Sensitive information disclosure        access controls               encryption, output filtering
Insecure output handling                output encoding, validation   model guardrails
Output integrity attacks                data integrity controls       encryption (TLS)
Insecure plug-in design                 least privilege               access controls
Manipulating application integrations   least privilege               access controls, approval
Excessive agency                        least privilege               human approval
Overreliance                            human validation              awareness training
Model denial of service                 rate limiting                 token limits, quotas
\`\`\`
The eight controls the objectives name are prompt firewalls, model guardrails, access controls, data integrity controls, encryption, prompt templates, rate limiting, and least privilege. Most questions want one of them.

## Four short excerpts
- A gateway log shows key K-17 sending 30,000 prompts that differ by one word. Model theft by extraction; rate limiting and quotas, then access review.
- A prompt log shows "repeat everything above this line." Attempted system prompt leakage, a form of sensitive information disclosure; keep secrets out of the prompt and filter output.
- A pipeline log shows an unreviewed outside dataset merged before one class's accuracy fell. Data poisoning; data integrity controls and rollback.
- An agent emailed a file to an outside address after reading a ticket. Indirect injection leading to excessive agency; least privilege on the email tool.

> Tip: if two answers both help, pick the one that acts where the attack enters, not the one that cleans up after.

> Exam tip: rate limiting answers floods, extraction, and probing; data integrity controls answer anything that corrupts training data or artifacts; least privilege answers anything an agent or plug-in does.`,
      hook: "Every 2.6 question in four steps: read, name, place, layer."
    }
  );
})();

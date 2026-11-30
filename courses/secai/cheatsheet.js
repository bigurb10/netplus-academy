// SecAI Academy memorization sheet for the CompTIA SecAI+ exam. AI concepts, data, the AI threat lists, attacks and
// their compensating controls, gateway and data controls, monitoring, AI-assisted security, and AI governance. Original content.
window.FRA = window.FRA || {};
FRA.cheatsheet = {
  title: "SecAI+ Memorization Sheet",
  intro: "Print this and keep it beside you while you study. SecAI+ rewards knowing the attack names, which control answers which attack, the data protections, and the governance frameworks by name. Every name on this sheet is fair game.",
  sections: [
    {
      id: "exam", title: "The exam itself",
      blocks: [
        { type: "table", cols: ["Fact", "Value"], rows: [
          ["Exam code", "CY0-001 (SecAI+), version V1"],
          ["Questions", "At most 60, multiple choice plus performance-based"],
          ["Time", "60 minutes"],
          ["Passing score", "600 on a scale of 100 to 900"],
          ["Recommended experience", "3 to 4 years of IT and about 2 years of hands-on cybersecurity; Security+, CySA+, or PenTest+ level knowledge"],
          ["Launched", "February 17, 2026"],
          ["Languages", "English and Japanese"],
          ["Retirement", "Estimated 3 years after launch"]
        ] },
        { type: "table", cols: ["Domain", "Weight", "What it asks"], rows: [
          ["1.0 Basic AI Concepts Related to Cybersecurity", "17%", "AI types, training, prompting, data, the AI life cycle"],
          ["2.0 Securing AI Systems", "40%", "Threat-modeling resources, model and gateway controls, access, data security, monitoring, attacks and compensating controls"],
          ["3.0 AI-assisted Security", "24%", "AI tools for defenders, how attackers use AI, automating security work"],
          ["4.0 AI Governance, Risk, and Compliance", "19%", "Roles and structures, responsible AI, AI risks, laws, frameworks, corporate policy"]
        ] },
        { type: "note", text: "This course's official-format test uses 67 percent, the exam's 600 divided by 900. CompTIA scales scores, so treat 67 percent as a target, not a prediction." },
        { type: "note", text: "Read for the qualifier: BEST, FIRST, MOST likely. The best control usually sits closest to the attack: fence untrusted text for injection, least privilege for excessive agency, provenance and signing for supply chain, rate and token limits for model denial of service." }
      ]
    },
    {
      id: "concepts", title: "AI types and training",
      blocks: [
        { type: "table", cols: ["Type", "One line", "Where security sees it"], rows: [
          ["Artificial intelligence (AI)", "The umbrella: machines doing tasks that normally need human judgment", "Every row below sits under it"],
          ["Machine learning (ML)", "Learns patterns from data instead of following hand-written rules", "Spam filters, malware classifiers, UEBA baselines"],
          ["Statistical learning", "Fits a mathematical function to data: regression predicts a number, classification predicts a label", "Risk scores, fraud likelihood, alert priority"],
          ["Deep learning", "Neural networks with many layers that learn their own features", "Image and voice recognition, deepfake detection"],
          ["Natural language processing (NLP)", "Software that reads, writes, and classifies human language", "Phishing detection, ticket triage, log summarization"],
          ["Transformer", "Neural network design that uses attention to weigh every token against every other token", "The engine inside every modern LLM"],
          ["Large language model (LLM)", "A transformer with billions of parameters trained on huge text corpora to predict the next token", "Chatbots, coding assistants, SOC copilots"],
          ["Small language model (SLM)", "A compact language model that runs on a laptop, phone, or single GPU", "On-device or private-data use where cost and data control matter"],
          ["Generative adversarial network (GAN)", "Two networks compete: a generator makes fakes, a discriminator tries to catch them", "Deepfakes, synthetic training data"],
          ["Generative AI", "Any model that creates new text, images, audio, video, or code", "Content creation for defenders and attackers alike"]
        ] },
        { type: "table", cols: ["Training term", "Meaning", "Security angle"], rows: [
          ["Supervised learning", "Training on labeled examples (this email is phishing, this one is not)", "Poisoned or wrong labels teach the wrong lesson"],
          ["Unsupervised learning", "Finding structure in unlabeled data: clusters, outliers", "Anomaly detection; an attacker who blends in looks normal"],
          ["Reinforcement learning", "Learning by reward and penalty from actions; RLHF uses human ratings as the reward", "A gamed reward signal skews behavior"],
          ["Federated learning", "Training happens where the data lives; only model updates travel to the central server", "Raw data stays private, but a malicious participant can send poisoned updates"],
          ["Model validation", "Checking the model on data it never trained on (holdout and test sets)", "Catches overfitting and poisoned behavior before release"],
          ["Overfitting", "The model memorizes training data instead of learning the pattern", "Memorized records can leak; raises membership inference risk"],
          ["Epoch", "One full pass of the training data through the model", "More epochs can mean more memorization"],
          ["Fine-tuning", "Further training a pretrained model on a smaller, task-specific dataset", "Inherits anything hidden in the base model; the fine-tuning set is a poisoning target"],
          ["Pruning", "Removing weights or neurons that contribute little", "Smaller and faster; re-test accuracy and safety after"],
          ["Quantization", "Storing weights at lower precision (for example 8-bit instead of 32-bit)", "Runs on cheaper hardware; can shift behavior, so re-evaluate"]
        ] },
        { type: "note", text: "Hardware words: training runs on GPUs; small models and inference can run on a CPU. Graphics processing units are a cost line in AI cost monitoring." }
      ]
    },
    {
      id: "prompting", title: "Prompting",
      blocks: [
        { type: "table", cols: ["Role", "Who writes it", "Trust"], rows: [
          ["System", "The developer or operator: identity, rules, tone, tools", "Trusted instructions, but not secret and not enforced"],
          ["User", "The person typing", "Untrusted input"],
          ["Assistant", "The model's own earlier replies", "Model output: verify before acting on it"],
          ["Retrieved or tool text", "Documents, web pages, tickets, tool results added to the prompt", "Untrusted data, even when it came from your own systems"]
        ] },
        { type: "table", cols: ["Technique", "What the prompt contains", "Use it when"], rows: [
          ["Zero-shot", "The instruction only, no examples", "The task is common and the format is simple"],
          ["One-shot", "The instruction plus one worked example", "You need a specific output format"],
          ["Multi-shot (few-shot)", "The instruction plus several examples", "The task is unusual or the labels are subtle"],
          ["Template", "A fixed prompt with marked slots for user and retrieved text", "Every production feature: consistency, and untrusted text is fenced as data"],
          ["System prompt", "Standing instructions sent before every conversation", "Setting role, scope, refusals, and output format"]
        ] },
        { type: "note", text: "The system prompt is not a security boundary. A model weighs all text in its context window together, so a clever user or a poisoned document can override it, and the prompt itself can leak. Never put secrets in it; enforce rules in code, gateways, and permissions." }
      ]
    },
    {
      id: "data", title: "Data for AI",
      blocks: [
        { type: "table", cols: ["Data processing step", "What it does", "Why security cares"], rows: [
          ["Data cleansing", "Removes duplicates, errors, junk, and stray secrets", "Fewer bad records and no keys or PII baked into the model"],
          ["Data verification", "Checks records against rules and trusted sources", "Catches tampered or fabricated records before training"],
          ["Data lineage", "Tracks where data went and every transformation it passed through", "Lets you trace a bad model back to the bad step"],
          ["Data provenance", "Records where the data came from and who supplied it", "Proves origin; unknown provenance is a poisoning risk"],
          ["Data integrity", "Proves data has not changed (hashes, signatures, access control)", "Detects tampering between collection and training"],
          ["Data augmentation", "Creates more training examples by varying existing ones", "Improves robustness; synthetic data must still be checked"],
          ["Data balancing", "Evens out how often each class or group appears", "Reduces bias against under-represented groups"]
        ] },
        { type: "table", cols: ["Data type", "Example", "Note"], rows: [
          ["Structured", "Database tables, CSV with fixed columns", "Easy to classify and mask field by field"],
          ["Semi-structured", "JSON, XML, log lines with key=value pairs", "Schema varies; secrets hide in free-text fields"],
          ["Unstructured", "Emails, PDFs, chat transcripts, images, audio", "Most AI input; hardest to redact"]
        ] },
        { type: "table", cols: ["Concept", "Meaning", "Risk and control"], rows: [
          ["Watermarking", "A hidden, detectable mark in AI output or in a dataset", "Proves origin and detects misuse; strong edits can strip it"],
          ["Retrieval-augmented generation (RAG)", "Fetch relevant documents at question time and add them to the prompt", "Retrieved text can carry indirect prompt injection; filter retrieval by the user's own permissions"],
          ["Embedding", "A list of numbers that captures the meaning of a text chunk", "Embeddings can be partly inverted back to text: protect them like the source"],
          ["Vector storage (vector database)", "Stores embeddings and finds the nearest matches to a query", "Needs access control, encryption, and integrity checks; poisoned vectors steer answers"],
          ["ETL (extract, transform, load)", "The pipeline that moves data into training sets and vector stores", "A pipeline step is a tampering point: log and verify it"]
        ] }
      ]
    },
    {
      id: "lifecycle", title: "The AI life cycle",
      blocks: [
        { type: "table", cols: ["Stage, in order", "Security task at this stage"], rows: [
          ["1. Business use case", "Confirm alignment with corporate objectives; decide whether AI is even needed; classify the data it will touch"],
          ["2. Data collection", "Check trustworthiness and authenticity of every source; record provenance; get rights to use the data"],
          ["3. Data preparation", "Cleanse, verify, label, balance; strip secrets and PII; hash the final set"],
          ["4. Model development or selection", "Vet third-party models (model card, license, signature, safe file format); secure the training environment"],
          ["5. Model evaluation", "Test accuracy, bias, safety, and robustness; red-team before release"],
          ["6. Deployment", "Gateway, guardrails, least-privilege access, encryption, secrets out of prompts"],
          ["7. Validation", "Confirm the deployed model behaves like the tested one, in the real environment"],
          ["8. Monitoring and maintenance", "Watch prompts, responses, drift, cost, and abuse; patch and retrain"],
          ["9. Feedback and iteration", "Feed findings back; re-run evaluation and guardrail tests after every change"]
        ] },
        { type: "table", cols: ["Human-centric principle", "Meaning", "Example"], rows: [
          ["Human-in-the-loop", "A person approves each decision before it takes effect", "An analyst approves every account lockout the AI proposes"],
          ["Human oversight", "People supervise the system and can intervene or stop it", "A kill switch and a dashboard of the agent's actions"],
          ["Human validation", "People check that outputs are correct before they are relied on", "A reviewer samples AI-written incident summaries each week"]
        ] },
        { type: "note", text: "The model development life cycle (MDLC) runs alongside the software development life cycle (SDLC): the same secure-by-design habits, plus data and model stages." }
      ]
    },
    {
      id: "owasp", title: "The OWASP lists",
      blocks: [
        { type: "table", cols: ["Exam name (LLM Top 10, older wording)", "2025 list entry", "Meaning"], rows: [
          ["Prompt injection", "LLM01 Prompt Injection", "Input that overrides the model's instructions, directly or hidden in retrieved content"],
          ["Sensitive information disclosure", "LLM02 Sensitive Information Disclosure", "The model reveals PII, secrets, training data, or confidential context"],
          ["Supply chain vulnerabilities", "LLM03 Supply Chain", "Compromised models, datasets, libraries, or plug-ins"],
          ["Training data poisoning", "LLM04 Data and Model Poisoning", "Corrupted training or fine-tuning data plants bias or backdoors"],
          ["Insecure output handling", "LLM05 Improper Output Handling", "Model output passed unchecked into browsers, shells, or databases"],
          ["Excessive agency", "LLM06 Excessive Agency", "The model has more tools, permissions, or autonomy than it needs"],
          ["System prompt leakage (part of disclosure in the older list)", "LLM07 System Prompt Leakage", "Hidden instructions or embedded secrets extracted by prompting"],
          ["RAG and embedding weaknesses (new in 2025)", "LLM08 Vector and Embedding Weaknesses", "Poisoned, leaky, or badly scoped vector stores"],
          ["Overreliance", "LLM09 Misinformation", "People trust confident but false output without checking"],
          ["Model denial of service", "LLM10 Unbounded Consumption", "Resource-heavy or flooding requests that exhaust compute or budget"],
          ["Insecure plug-in design", "Folded into LLM06 Excessive Agency and LLM03 Supply Chain", "Plug-ins that accept free text, lack auth, or run with broad rights"],
          ["Model theft", "Folded into LLM10 Unbounded Consumption", "Copying the model by mass querying or stealing weights"]
        ] },
        { type: "table", cols: ["ML Security Top 10", "Meaning"], rows: [
          ["ML01 Input manipulation attack", "Crafted inputs fool the model at prediction time without changing it"],
          ["ML02 Data poisoning attack", "Corrupted training data skews what the model learns"],
          ["ML03 Model inversion attack", "Probing outputs to reconstruct sensitive training data"],
          ["ML04 Membership inference attack", "Working out whether a specific record was in the training set"],
          ["ML05 Model theft", "Replicating a model by querying it or stealing its parameters"],
          ["ML06 AI supply chain attacks", "Compromise through third-party models, libraries, or datasets"],
          ["ML07 Transfer learning attack", "Malicious behavior in a pretrained model survives fine-tuning"],
          ["ML08 Model skewing", "Feedback or repeated interaction slowly shifts the model's behavior"],
          ["ML09 Output integrity attack", "Tampering with the model's output after inference, before anyone reads it"],
          ["ML10 Model poisoning", "Directly altering the model's parameters or training to plant harmful behavior"]
        ] },
        { type: "note", text: "The LLM list covers apps built on language models. The ML list covers any trained model, including classifiers and detectors. Questions use the exam's names; know both columns." }
      ]
    },
    {
      id: "frameworks", title: "Threat-modeling resources",
      blocks: [
        { type: "table", cols: ["Resource", "What it is", "Reach for it when"], rows: [
          ["OWASP Top 10 for LLM applications", "The ten most critical risks in apps built on language models", "Reviewing a chatbot, copilot, or agent design"],
          ["OWASP Machine Learning Security Top 10", "The ten most critical attacks on trained models", "Reviewing a classifier, detector, or training pipeline"],
          ["MITRE ATLAS", "Adversary tactics, techniques, and real case studies against AI, modeled on MITRE ATT&CK", "Mapping an incident or red-team plan to known adversary behavior"],
          ["MIT AI Risk Repository", "An open catalog of AI risks classified by cause and by domain (misuse, discrimination, privacy, safety, and more)", "Building a broad risk register, including non-technical harms"],
          ["CVE AI Working Group", "The CVE program's group defining how AI-system vulnerabilities get CVE records", "Tracking or reporting a specific vulnerable model, library, or AI product"],
          ["CWE", "The catalog of weakness types behind vulnerabilities", "Naming the root-cause class of a flaw in AI app code"],
          ["STRIDE applied to AI", "Spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege, walked over each AI component", "Structured design review of a new AI feature"],
          ["Attack tree", "A goal at the root, ways to reach it as branches", "Showing how several weak points chain into one outcome"]
        ] },
        { type: "list", title: "AI assets to list in every threat model", cols: 2, items: [
          "Model weights and configuration",
          "Training, fine-tuning, and evaluation data",
          "System prompt and prompt templates",
          "Vector store and its embeddings",
          "Tools, plug-ins, and MCP servers the model can call",
          "API keys, OAuth tokens, and service identities",
          "Prompt and response logs",
          "The output's downstream consumers (browser, shell, database, ticket system)"
        ] }
      ]
    },
    {
      id: "attacks", title: "Attacks and their compensating controls",
      blocks: [
        { type: "table", cols: ["Attack", "Sign in the evidence", "First compensating control"], rows: [
          ["Prompt injection (direct)", "User text says ignore previous instructions, act as, or reveal", "Prompt firewall; prompt templates; model guardrails"],
          ["Prompt injection (indirect)", "The instruction arrives inside a retrieved page, email, file, or ticket", "Prompt templates that fence retrieved text as data; least privilege for tools"],
          ["Jailbreaking", "Role play, hypotheticals, encodings, or long fake dialogues to get banned output", "Model guardrails on input and output; prompt firewall"],
          ["Circumventing AI guardrails", "Rephrasing, splitting, or encoding a request until a filter misses it", "Layered guardrails tested against varied attacks"],
          ["Input manipulation", "Small crafted changes to an input flip a classifier's decision", "Input validation, adversarial testing, model guardrails"],
          ["Data poisoning", "Unreviewed or outside data merged before accuracy shifted for one class", "Data integrity controls: provenance, review, hashing, access control"],
          ["Model poisoning", "Model parameters or training process altered", "Data integrity controls on artifacts; access controls on the pipeline"],
          ["Backdoor attack", "The model behaves normally except when a specific trigger appears", "Data integrity controls; evaluation with trigger hunting; trusted sources only"],
          ["Trojan attack", "A model or component that hides malicious function inside useful function", "Signed artifacts from trusted sources; scanning; isolation"],
          ["Introducing biases", "Skewed or slanted data pushes unfair outcomes for a group", "Data integrity controls and balancing; bias auditing"],
          ["Model skewing", "Feedback loop or ratings slowly drift the model in one direction", "Rate limiting feedback; access controls; monitor drift; review feedback before retraining"],
          ["Transfer learning attack", "Bad behavior persists after fine-tuning a downloaded base model", "Vet base models (provenance, signatures, evaluation)"],
          ["AI supply chain attack", "Unsigned model file, pickle-based format, unknown publisher, compromised library", "Data integrity controls: signatures, SBOM, model cards, scanning, safe formats"],
          ["Model inversion", "Many crafted queries reconstruct features of training records", "Rate limiting; access controls; output limits; differential privacy"],
          ["Membership inference", "Queries probe confidence scores to test if a record was trained on", "Hide confidence scores; rate limiting; differential privacy"],
          ["Model theft", "One key sends thousands of near-identical queries; or weights copied", "Rate limiting and quotas; access controls; encryption of weights"],
          ["Sensitive information disclosure", "Replies contain PII, secrets, or the system prompt", "Keep secrets out of prompts; output filtering; access controls; encryption"],
          ["Insecure output handling", "Model output rendered as HTML or run as SQL or shell (XSS, SQL injection)", "Treat output as untrusted: encode, validate, parameterize"],
          ["Output integrity attack", "The answer is altered between the model and the user", "Integrity checks and signing on output; TLS; access controls"],
          ["Insecure plug-in design", "A plug-in takes free-text commands with broad rights and no auth", "Least privilege; typed parameters; authentication on every call"],
          ["Manipulating application integrations", "The model is steered into misusing a connected app (CRM, email, ticketing)", "Least privilege on each integration; human approval for writes"],
          ["Excessive agency", "An agent deletes, sends, or buys with no approval", "Least privilege; scoped tools; human approval for high-impact actions"],
          ["Overreliance", "Staff act on AI output without checking it", "Human validation; confidence display; awareness training"],
          ["Model denial of service (DoS)", "Floods of huge or slow prompts; latency and cost spike", "Rate limiting; token limits; input quotas"]
        ] },
        { type: "list", title: "The eight compensating controls the exam names", cols: 2, items: [
          "Prompt firewalls",
          "Model guardrails",
          "Access controls",
          "Data integrity controls",
          "Encryption",
          "Prompt templates",
          "Rate limiting",
          "Least privilege"
        ] },
        { type: "note", text: "Method: read the evidence, name the attack, place the control closest to where the attack enters, then add a second layer behind it." }
      ]
    },
    {
      id: "controls", title: "Model, gateway, and access controls",
      blocks: [
        { type: "table", cols: ["Model control", "What it does", "Limit"], rows: [
          ["Model evaluation", "Tests accuracy, safety, bias, and red-team results before release and after changes", "Only as good as the test set"],
          ["Model guardrails", "Classifiers or rules that check input before the model and output after it", "Can be evaded; must be layered and tested"],
          ["Prompt templates", "Fixed prompts with marked slots; untrusted text goes in a fenced data slot", "Reduces but does not eliminate injection"]
        ] },
        { type: "table", cols: ["Gateway control", "Stops", "Tuning note"], rows: [
          ["Prompt firewall", "Known injection and jailbreak patterns in incoming prompts", "Sees only the user's message, not text retrieved later"],
          ["Rate limits", "Flooding, scraping, extraction by mass querying", "Per client or key, over a time window; set above real users' peak"],
          ["Token limits", "Very long prompts that burn compute and cost (model denial of service)", "Set above the longest legitimate prompt"],
          ["Input quotas: data size", "Oversized uploads and payloads", "Bytes per request"],
          ["Input quotas: quantity", "Too many requests or files per user per day", "Daily or monthly budget per key"],
          ["Modality limits", "Unexpected media types (audio, images) sent to a text feature", "Allow only the types the feature needs"],
          ["Endpoint access controls", "Unauthenticated or unknown callers", "Authentication, IP allow lists, private endpoints in a VPC"]
        ] },
        { type: "table", cols: ["Guardrail testing step", "Detail"], rows: [
          ["Build a test suite", "Role play, instruction override, encoding (base64, split words), many-shot, plus benign prompts"],
          ["Measure both errors", "Miss rate (attacks let through) and false block rate (good prompts stopped)"],
          ["Red team", "People try new attacks the suite does not have yet"],
          ["Regression test", "Re-run the whole suite after every prompt, model, or guardrail change"]
        ] },
        { type: "table", cols: ["Access area", "Controls"], rows: [
          ["Model access", "Who may call, fine-tune, download, or replace a model; IAM roles; separate dev and production"],
          ["Data access", "Training data and vector stores locked down; retrieval filtered by the asking user's permissions"],
          ["Agent access", "Each agent its own identity; only the tools it needs; read-only by default; human approval for risky actions"],
          ["Network and API access", "API keys in a vault, OAuth scopes, private endpoints in a VPC, NACLs, TLS, IdP-backed sign-in with MFA"]
        ] }
      ]
    },
    {
      id: "datasec", title: "Data security for AI",
      blocks: [
        { type: "table", cols: ["Encryption", "Covers", "Example"], rows: [
          ["In transit", "Data moving between app, gateway, model API, and pipeline stages", "TLS (HTTPS) to the model endpoint"],
          ["At rest", "Training sets, model weights, vector stores, logs, backups", "Disk or database encryption with keys held in a KMS"],
          ["In use", "Data while the model is processing it in memory", "Confidential computing in a trusted execution environment"]
        ] },
        { type: "table", cols: ["Data safety control", "What it does", "Example"], rows: [
          ["Data anonymization", "Removes identity so records cannot be tied to a person", "Replace names and IDs, generalize ages and ZIP codes; beware re-identification"],
          ["Data classification labels", "Tags data by sensitivity so policy can act on it", "Label Confidential blocks the record from a public model"],
          ["Data redaction", "Removes the sensitive part entirely", "Card number deleted from a chat transcript before it is sent"],
          ["Data masking", "Hides part of a value while keeping its shape", "Card shown as **** **** **** 4417"],
          ["Data minimization", "Collect and send only what the task needs", "Send the ticket text, not the whole customer record"]
        ] },
        { type: "note", text: "Regulated data is a classification question first: PII, PCI DSS card data, and GDPR personal data decide which models may see a record at all." }
      ]
    },
    {
      id: "monitoring", title: "Monitoring and auditing",
      blocks: [
        { type: "table", cols: ["Monitor", "Watch for"], rows: [
          ["Prompt monitoring: query", "Injection patterns, secrets or PII pasted in, off-topic abuse"],
          ["Prompt monitoring: response", "Leaked secrets, policy violations, harmful content, unexpected tool calls"],
          ["Log monitoring", "Spikes, new clients, failed auth, repeated near-identical queries"],
          ["Log sanitization", "Strip secrets and PII before the log is stored"],
          ["Log protection", "Restricted access, integrity (hashing, write-once), retention limits; send to the SIEM"],
          ["Response confidence level", "Low-confidence answers flagged or sent to a human"],
          ["Rate monitoring", "Requests per client over time; scraping and extraction patterns"]
        ] },
        { type: "table", cols: ["AI cost monitoring", "Drivers"], rows: [
          ["Prompts", "Input tokens per request and per user"],
          ["Storage", "Training data, vector stores, logs, model copies"],
          ["Response", "Output tokens; long answers cost more"],
          ["Processing", "GPU and CPU time for inference, training, and embedding"]
        ] },
        { type: "table", cols: ["Audit for", "Method"], rows: [
          ["Hallucinations", "Sample answers and check them against sources"],
          ["Accuracy", "Score against a labeled test set: accuracy, precision, recall"],
          ["Bias and fairness", "Compare outcomes across groups"],
          ["Access", "Review who called which model and data, and whether they should have"]
        ] },
        { type: "table", cols: ["Metric", "Formula", "Answers"], rows: [
          ["Accuracy", "(TP + TN) / total", "How often is the model right overall?"],
          ["Precision", "TP / (TP + FP)", "When it says yes, how often is it right?"],
          ["Recall", "TP / (TP + FN)", "Of the real yeses, how many did it catch?"],
          ["Specificity", "TN / (TN + FP)", "Of the real noes, how many did it clear?"]
        ] }
      ]
    },
    {
      id: "assisted", title: "AI-assisted security",
      blocks: [
        { type: "table", cols: ["Tool", "What it is", "Watch out for"], rows: [
          ["IDE plug-in", "Coding assistant inside the integrated development environment", "Code and secrets sent to the vendor; insecure suggestions"],
          ["Browser plug-in", "Assistant that reads the pages you visit", "Reads everything on screen, including internal apps; hidden page instructions"],
          ["CLI plug-in", "Assistant in the command-line interface that writes or runs commands", "Running a suggested command without reading it"],
          ["Chatbot", "Conversational assistant, public or internal", "Data pasted into public tools (shadow AI)"],
          ["Personal assistant", "Agent acting on your mail, calendar, and files", "Broad delegated access; indirect injection from incoming mail"],
          ["MCP server", "A Model Context Protocol server exposes tools and data to a model in a standard way", "Tool poisoning, over-broad scopes, unvetted third-party servers"]
        ] },
        { type: "table", cols: ["Use case", "AI helps by", "Keep in mind"], rows: [
          ["Signature matching", "Writing and tuning detection rules", "Signatures miss new attacks"],
          ["Anomaly detection", "Learning a baseline and flagging departures", "False positives; attackers who blend in"],
          ["Pattern recognition", "Linking events across sources", "Correlation is not proof"],
          ["Fraud detection", "Scoring transactions in real time", "Bias and drift as fraud changes"],
          ["Code quality and linting", "Spotting bugs and style issues", "Verify fixes; it can invent APIs"],
          ["Vulnerability analysis", "Reading code, configs, and scan output to rank risk", "Confirm findings before acting"],
          ["Automated penetration testing", "Running and chaining test steps", "Written authorization and scope first"],
          ["Threat modeling", "Drafting assets, threats, and controls", "A human owns the final model"],
          ["Incident management", "Triage, enrichment, timeline building", "The analyst stays accountable"],
          ["Summarization", "Condensing alerts, logs, and reports", "Can drop the one detail that matters"],
          ["Translation", "Reading foreign-language threat intel and phishing", "Check meaning before acting"]
        ] },
        { type: "table", cols: ["Automation", "Example", "Guardrail"], rows: [
          ["Scripting tools: low-code", "Visual workflow with some custom script steps", "Review generated scripts before they run"],
          ["Scripting tools: no-code", "Drag-and-drop automation with no scripting", "Least privilege for the connectors"],
          ["Document synthesis and summarization", "Drafting policies and incident reports", "Human review; no secrets in prompts"],
          ["Incident response ticket management", "Auto-triage, dedupe, enrich, route tickets in the ITSM tool", "Audit trail; humans close incidents"],
          ["Change management: AI-assisted approvals", "AI scores risk and approves low-risk standard changes (ITIL style)", "Thresholds; humans approve high-risk changes"],
          ["Automated deployment and rollback", "Ship, watch health checks, roll back on failure", "Tested rollback plan"],
          ["AI agents", "Plan, call tools, loop until the goal is met", "Scoped credentials, approval gates, kill switch, full logging"],
          ["CI/CD: code scanning", "SAST in the pipeline; DAST against the running app", "Fail the build on serious findings"],
          ["CI/CD: software composition analysis (SCA)", "Checks third-party libraries and their known CVEs", "Keep an SBOM"],
          ["CI/CD: unit testing", "Tests small pieces of code", "AI-written tests still need review"],
          ["CI/CD: regression testing", "Confirms old behavior still works after a change", "Include guardrail tests for AI features"],
          ["CI/CD: model testing", "Accuracy, safety, and bias gates before a model ships", "Block promotion on failure"],
          ["Infrastructure as code (IaC)", "Pipelines deploy infrastructure from versioned files", "Scan IaC for misconfigurations"]
        ] }
      ]
    },
    {
      id: "offense", title: "How attackers use AI",
      blocks: [
        { type: "table", cols: ["Technique", "What AI adds", "Defense"], rows: [
          ["Deepfake (AI-generated content)", "Realistic fake voice and video", "Call-back verification on a known number; code words; out-of-band approval"],
          ["Impersonation", "Cloned executive or help-desk voices and writing style", "Verify identity through a second channel"],
          ["Misinformation", "False content spread without intent to deceive", "Verification, provenance labels"],
          ["Disinformation", "False content spread on purpose to deceive", "Content provenance, watermarking, rapid response"],
          ["Adversarial networks", "GANs that generate content to evade detectors", "Detectors retrained on adversarial samples"],
          ["Reconnaissance", "Fast collection and summary of public data on targets", "Limit public exposure; monitor for scraping"],
          ["Social engineering", "Fluent, tailored phishing in any language at scale", "Awareness training; email authentication; reporting"],
          ["Obfuscation", "Rewriting code and lures so filters miss them", "Behavior-based detection (EDR), not only signatures"],
          ["Automated data correlation", "Joining leaked and public data into rich target profiles", "Breach monitoring; credential resets; MFA"],
          ["Attack vector discovery", "Scanning and reasoning about exposed services", "Patch, reduce attack surface, WAF"],
          ["Payloads", "Generating and varying exploit payloads", "Input validation; WAF; IDS signatures plus behavior rules"],
          ["Malware", "Polymorphic code that changes on every build", "EDR behavior detection; application allow lists"],
          ["Honeypot", "Attackers use AI to spot decoys, and to build fake services of their own", "Realistic decoys; monitor for fingerprinting"],
          ["DDoS", "Coordinating bots and adapting traffic to dodge filters", "CDN and DDoS protection service; rate limiting"]
        ] }
      ]
    },
    {
      id: "grc", title: "Governance, risk, and compliance (GRC)",
      blocks: [
        { type: "table", cols: ["Structure", "Purpose"], rows: [
          ["AI Center of Excellence", "A cross-functional team that sets AI standards, approves use cases, and shares practice"],
          ["AI policies and procedures", "Acceptable use, model approval, data use, incident handling, vendor review"],
          ["AI governance board", "Approves high-risk uses and accepts residual risk"]
        ] },
        { type: "table", cols: ["Role", "Primary duty"], rows: [
          ["Data scientist", "Explores data and builds and evaluates models"],
          ["AI architect", "Designs the overall AI solution and how it fits the business systems"],
          ["Machine learning engineer", "Turns models into production code and trains them at scale"],
          ["Platform engineer", "Builds and runs the compute, storage, and tooling the AI runs on"],
          ["MLOps engineer", "Automates the model pipeline: versioning, deployment, monitoring, retraining"],
          ["AI security architect", "Designs security controls for AI systems: threat models, gateways, access"],
          ["AI governance engineer", "Builds policy into tooling: approvals, logging, model inventory, policy checks"],
          ["AI risk analyst", "Identifies and rates AI risks and tracks them in the risk register"],
          ["AI auditor", "Independently checks that AI systems follow policy, law, and standards"],
          ["Data engineer", "Builds the pipelines (ETL) that collect, clean, and deliver data"]
        ] },
        { type: "table", cols: ["Responsible AI principle", "Meaning"], rows: [
          ["Fairness", "Similar people get similar outcomes; no unjust discrimination"],
          ["Reliability and safety", "Works as intended, fails safely, resists misuse"],
          ["Transparency", "People know when AI is used and how it was built"],
          ["Privacy and security", "Personal data protected; differential privacy adds noise so no single record can be singled out"],
          ["Explainability", "A decision can be explained in terms a person understands"],
          ["Inclusiveness", "Designed for the full range of people who will use or be affected by it"],
          ["Accountability", "A named person or team answers for the system's outcomes"],
          ["Consistency", "The same input gets the same quality of answer over time"],
          ["Awareness training", "Staff know the rules, the risks, and how to report problems"]
        ] },
        { type: "table", cols: ["AI risk", "Example"], rows: [
          ["Introduction of bias", "A hiring model trained on past hires prefers one group"],
          ["Accidental data leakage", "An employee pastes customer records into a public chatbot"],
          ["Reputational loss", "A public bot says something offensive and it goes viral"],
          ["Accuracy and performance of the model", "Drift makes the fraud model miss new schemes"],
          ["Intellectual property (IP) risks", "Training data used without rights; output that copies protected work; trade secrets leaked in prompts"],
          ["Autonomous systems", "An agent takes a harmful action with no human in the loop"],
          ["Shadow IT and shadow AI", "Unapproved tools and AI services used without IT knowing"]
        ] },
        { type: "table", cols: ["Law or framework", "Key points"], rows: [
          ["EU AI Act", "Risk-based. Unacceptable risk: prohibited. High risk: strict duties (risk management, data quality, documentation, human oversight). Limited risk: transparency duties (tell people they deal with AI, label deepfakes). Minimal risk: no new duties. Reaches providers outside the EU whose systems are used in the EU"],
          ["OECD AI Principles", "Inclusive growth and well-being; human rights and democratic values including fairness and privacy; transparency and explainability; robustness, security, and safety; accountability"],
          ["ISO/IEC 42001", "AI management system standard; an organization can be certified against it"],
          ["ISO/IEC 23894", "Guidance on AI risk management; guidance, not a certifiable standard"],
          ["NIST AI RMF (AIRMF)", "Voluntary framework with four functions: Govern (culture, policy, roles), Map (context and risks), Measure (analyze and track), Manage (prioritize and act)"],
          ["GDPR", "EU personal data law: lawful basis, minimization, rights of the person, applies to training data and prompts that hold personal data"]
        ] },
        { type: "table", cols: ["Corporate policy item", "Meaning"], rows: [
          ["Sanctioned vs. unsanctioned", "Approved AI tools versus tools staff use without approval"],
          ["Private vs. public models", "Models you host or contract privately versus shared public services that may log or train on input"],
          ["Sensitive data governance", "Which classification labels may go to which models"],
          ["Third-party compliance evaluations", "Vendor questionnaires, SOC 2 reports, model cards, contract terms on data use"],
          ["Data sovereignty", "Data is subject to the laws of the country where it is stored or processed; choose regions on purpose"]
        ] },
        { type: "note", text: "Shadow AI response: find it (proxy, DNS, CASB, expense reports), then offer a sanctioned alternative and training. A block with no alternative drives usage further out of sight." }
      ]
    },
    {
      id: "ecosystem", title: "Security tools around AI",
      blocks: [
        { type: "table", cols: ["Tool", "Role with AI"], rows: [
          ["SIEM", "Collects AI gateway and app logs; alerts on abuse patterns"],
          ["SOAR", "Runs playbooks, increasingly with AI steps; keep approval gates"],
          ["SOC and MSSP", "The analysts, in-house or outsourced, who use AI triage and own the outcome"],
          ["EDR", "Behavior detection that catches AI-varied malware"],
          ["IDS", "Network detection; AI helps tune signatures"],
          ["WAF", "Filters web attacks; sits in front of AI apps alongside the AI gateway"],
          ["IAM and IdP", "Identity for users, agents, and services; MFA; federation with OAuth and LDAP directories"],
          ["CRM", "A common integration an agent might read or write; scope it tightly"],
          ["SSH", "Admin access to model servers; key-based, logged"],
          ["LAN and VPC", "Keep model endpoints on private networks with NACLs"],
          ["CDN", "Caches and shields public endpoints; absorbs DDoS"],
          ["SQL databases", "Never pass model output into a query string; parameterize"]
        ] }
      ]
    }
  ]
};

// SecAI Academy course pack manifest. Everything the FieldReady Academy engine needs to know about this course.
window.FRA = window.FRA || {};
FRA.course = {
  id: "secai",
  name: "SecAI Academy",
  short: "AI",
  brand: "FieldReady Academy",
  catalogUrl: "/",
  exam: { vendor: "CompTIA", title: "CompTIA SecAI+", code: "CY0-001", questions: 60, minutes: 60, passPct: 67 },
  description: "Self-paced CompTIA SecAI+ (CY0-001) exam prep with AI security labs, PBQs, adaptive training, and practice exams.",
  seo: {
    title: "CompTIA SecAI+ CY0-001 Practice Tests and Study Guide | SecAI Academy",
    h1: "CompTIA SecAI+ (CY0-001) Practice Tests and Study Guide",
    intro: "SecAI Academy is a free SecAI+ study guide and practice-test course for the CompTIA SecAI+ CY0-001 exam. Forty-four lessons follow the exam's four domains: AI concepts, securing AI systems, AI-assisted security, and AI governance, risk, and compliance. Six hands-on labs let you inject a prompt, leak a system prompt, rein in an over-powered agent, test guardrails, and tune an AI gateway, all on screen, and ten PBQs rehearse the exam's performance-based questions. A printable cheat sheet collects the attack names, controls, and frameworks, and every CY0-001 practice test is built from the domain weights. If you want an AI security certification or LLM security training that maps to a real exam, this course teaches each topic the way SecAI+ exam questions ask about it, free while the site launches.",
    phrases: ["SecAI+ study guide", "CY0-001 practice test", "SecAI+ exam questions", "AI security certification", "LLM security training"],
    pbqPhrases: ["SecAI+ PBQs", "CY0-001 performance-based questions", "SecAI+ PBQ practice"],
    related: ["secplus", "netplus"],
    faq: [
      { q: "How many questions are on the SecAI+ exam?", a: "At most 60 questions in 60 minutes, a mix of multiple choice and performance-based questions." },
      { q: "What is the SecAI+ passing score?", a: "600 on a scale of 100 to 900. This course's official-format test asks for 67 percent, that score divided by 900." },
      { q: "When did SecAI+ launch, and how long will CY0-001 run?", a: "CompTIA launched SecAI+ (exam CY0-001) on February 17, 2026, and estimates the exam will retire about three years after launch. It is offered in English and Japanese." },
      { q: "Who should take SecAI+?", a: "CompTIA recommends 3 to 4 years in IT and about 2 years of hands-on cybersecurity, with Security+, CySA+, PenTest+, or equivalent knowledge. No certification is required before you sit the exam." },
      { q: "What does SecAI+ cover?", a: "Four domains: basic AI concepts related to cybersecurity (17 percent), securing AI systems (40 percent), AI-assisted security (24 percent), and AI governance, risk, and compliance (19 percent)." },
      { q: "Do the labs need an AI account?", a: "No. Every lab runs on screen with scripted replies, so nothing is sent to a real model and nothing costs money." },
      { q: "Is this course from CompTIA?", a: "No. SecAI Academy is an independent course and is not affiliated with or endorsed by CompTIA. Its lessons and questions are original and never reproduce exam content." },
      { q: "Is the course free?", a: "Yes. The lessons, labs, PBQs, cheat sheet, and unlimited practice tests are free while the site launches." }
    ]
  },
  domains: [
    { id: 1, name: "Basic AI Concepts Related to Cybersecurity", short: "Concepts", pct: 17, quota: 8 },
    { id: 2, name: "Securing AI Systems", short: "Securing", pct: 40, quota: 20 },
    { id: 3, name: "AI-assisted Security", short: "AI-assisted", pct: 24, quota: 12 },
    { id: 4, name: "AI Governance, Risk, and Compliance", short: "GRC", pct: 19, quota: 10 }
  ],
  // Practice tests pass at 80%; the official-format test uses 67%, the exam's 600 of 900.
  test: { questions: 50, minutes: 50, passPct: 80, passesNeeded: 3, passWindow: 5, starterPerDomain: 2, checkpointN: 4, checkpointPass: 3, pbqInTest: 2 },
  starterPool: {
    1: ["u1l1", "u1l2", "u1l3", "u1l4", "u1l5", "u1l7", "u1l6"],
    2: ["u2l1", "u2l2", "u2l4", "u2l5", "u2l6", "u2l8", "u2l9", "u2l10", "u2l11", "u2l13", "u2l14", "u2l15", "u2l16", "u2l18", "u2l3", "u2l7", "u2l12", "u2l17"],
    3: ["u3l1", "u3l2", "u3l3", "u3l5", "u3l6", "u3l8", "u3l10", "u3l11", "u3l4", "u3l7", "u3l9"],
    4: ["u4l1", "u4l2", "u4l3", "u4l4", "u4l6", "u4l7", "u4l8", "u4l5"]
  },
  core: {
    1: ["u1l1", "u1l2", "u1l3", "u1l4", "u1l5", "u1l7"],
    2: ["u2l1", "u2l2", "u2l4", "u2l5", "u2l6", "u2l8", "u2l9", "u2l10", "u2l11", "u2l13", "u2l14", "u2l15", "u2l16", "u2l18"],
    3: ["u3l1", "u3l2", "u3l3", "u3l5", "u3l6", "u3l8", "u3l10", "u3l11"],
    4: ["u4l1", "u4l2", "u4l3", "u4l4", "u4l6", "u4l7", "u4l8"]
  },
  freeCourse: true,
  free: { lessons: 15 },
  upgradeUrl: "",
  feedbackEndpoint: "https://api.fieldreadyacademy.com/v1/feedback",
  realExamNote: "The real exam passes at 600 on a 100 to 900 scale. This course's official-format test uses 67%, that score divided by 900.",
  examDay: [
    "At most 60 questions in 60 minutes is about a minute each, and PBQs take longer: flag the PBQs, answer the quick questions, and come back.",
    "Read for the qualifier: FIRST, BEST, MOST likely. The best control is the one closest to the attack: a prompt firewall or template for injection, least privilege for excessive agency, provenance and signing for supply chain, rate and token limits for model denial of service.",
    "Know the exam's attack names and the OWASP, MITRE ATLAS, and NIST AI RMF names cold.",
    "Bring the identification CompTIA's testing rules require, with the name matching your CompTIA account."
  ],
  generatedNote: "Attack-to-control matching, OWASP categories, prompting techniques, data-safety controls, responsible-AI principles, and model metrics from a confusion matrix are generated fresh every time.",
  legacyStoreKeys: []
};

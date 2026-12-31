export interface RoleCategoryGroup {
  category: string;
  roles: string[];
}

export interface RoleDefaultSpec {
  skills: string;
  jd: string;
  tools?: { terminal: number; word: number; resume: number };
  langs?: string;
  dsa?: boolean;
}

export interface DurationTier {
  minutes: number;
  priceUsd: number;
  label: string;
  subtitle?: string;
  desc?: string;
}

export interface SubscriptionPlan {
  id: string;
  label: string;
  months: number;
  priceUsd: number;
  includedInterviews: number;
  popular?: boolean;
  savingsLabel?: string | null;
  subtitle?: string;
  costPerInterview?: number;
}

export const PURPOSE_OPTIONS = [
  {
    key: 'job',
    label: 'Full-Time Job Hiring',
    desc: 'Check the skills needed for a permanent role.',
  },
  {
    key: 'internship',
    label: 'Internship Assessment',
    desc: 'Ask about coursework, projects and how applicants learn.',
  },
  {
    key: 'campus',
    label: 'Campus Placement Drive',
    desc: 'Use the same interview for a group of students.',
  },
  {
    key: 'freelance',
    label: 'Freelance / Contractor',
    desc: 'Check experience with similar projects and deadlines.',
  },
  {
    key: 'trainee',
    label: 'Apprenticeship / Trainee',
    desc: 'Ask about basic skills and how applicants follow instructions.',
  },
  {
    key: 'promotion',
    label: 'Internal Promotion',
    desc: 'Review experience and readiness for new responsibilities.',
  },
] as const;

export const EXPERIENCE_OPTIONS = ['0-1 Yrs', '1-3 Yrs', '3-5 Yrs', '5+ Yrs'] as const;

export const QUALIFICATION_TAGS = [
  'B.Tech / B.E (CS / IT)',
  'BCA / MCA',
  'M.Tech / MS in CS',
  'B.Sc Computer Science',
  'Diploma in Engineering',
  'Bootcamp / Self-Taught',
  'Any Engineering Degree',
  'Any Graduate Degree',
] as const;

export const STANDARD_ASSESSMENT_RULES = [
  { id: 'camera', key: 'Camera', text: 'Camera & Microphone Active' },
  { id: 'focus', key: 'Focus', text: 'Browser Focus & Anti-Tab Switch' },
  { id: 'objective', key: 'Objective', text: 'Objective Technical Scoring' },
  { id: 'privacy', key: 'DPDP', text: 'DPDP Act 2023 Compliant Privacy' },
  { id: 'code', key: 'Code', text: 'Verified Code Execution' },
] as const;

export const COMPILER_LANGUAGE_OPTIONS = [
  { id: 'javascript', label: 'JavaScript (Node)' },
  { id: 'python', label: 'Python 3' },
  { id: 'sql', label: 'SQL (SQLite/PG)' },
  { id: 'cpp', label: 'C++ 20' },
  { id: 'java', label: 'Java 17' },
] as const;

export function compilerLanguages(raw?: string | null): string[] {
  const values = (raw || '')
    .toLowerCase()
    .split(',')
    .map((s) => s.trim());
  const allowed = COMPILER_LANGUAGE_OPTIONS.filter((lang) => values.includes(lang.id)).map(
    (lang) => lang.id,
  );
  return allowed.length ? allowed : ['javascript', 'python', 'sql'];
}

export const ROLE_PRESETS: Record<
  string,
  { label: string; title: string; skills: string; jd: string }
> = {
  backend_python: {
    label: 'Backend Python & SQL',
    title: 'Junior Python / Backend Engineer',
    skills: 'Python, SQL, REST APIs, Git',
    jd: 'Looking for a backend engineer proficient in Python, SQL databases, API integration, and Git. Candidates will be assessed on foundational problem-solving, clean code execution, and database queries.',
  },
  frontend_react: {
    label: 'Frontend React & TS',
    title: 'Frontend Developer (React / TypeScript)',
    skills: 'React, TypeScript, JavaScript, HTML/CSS, REST APIs, Git',
    jd: 'Seeking a frontend software engineer to build responsive user interfaces using React and TypeScript. Must understand component state management, asynchronous API data fetching, and web performance optimization.',
  },
  fullstack_node: {
    label: 'Full-Stack Node + React',
    title: 'Full-Stack Developer (Node.js / React)',
    skills: 'JavaScript, Node.js, React, SQL, REST APIs, Git, Docker',
    jd: 'Looking for a full-stack engineer who can develop Node.js backend services and React frontend clients. Focus on end-to-end data flow, database schemas, authentication, and clean modular code.',
  },
  data_sql: {
    label: 'Data / SQL Engineer',
    title: 'Data Engineer / SQL Developer',
    skills: 'SQL, Python, PostgreSQL, Data Structures, Git',
    jd: 'Seeking a developer focused on SQL databases, schema normalization, query optimization, indexing strategies, and automated data pipelines.',
  },
  devops: {
    label: 'DevOps & Cloud',
    title: 'DevOps & Cloud Engineer',
    skills: 'Docker, Kubernetes, AWS, Linux / Bash, Git, CI/CD',
    jd: 'Responsible for containerized application deployments, infrastructure automation, Docker builds, and cloud service integration.',
  },
  mobile: {
    label: 'Mobile App Developer',
    title: 'Mobile App Developer (React Native / Flutter)',
    skills: 'Mobile Development, JavaScript, React Native, REST APIs, Git',
    jd: 'Looking for a mobile developer to build cross-platform applications. Knowledge of mobile UI patterns, asynchronous data syncing, and native device APIs.',
  },
};

export const ROLE_CATEGORIES: RoleCategoryGroup[] = [
  {
    category: 'Software & Tech',
    roles: [
      'Frontend Developer (React / Angular / Vue)',
      'Backend Developer (Node.js / Java / Python / Go)',
      'Full Stack Developer',
      'Mobile App Developer (Android / iOS / Flutter / React Native)',
      'DevOps Engineer',
      'Cloud Engineer (AWS / Azure / GCP)',
      'Site Reliability Engineer (SRE)',
      'QA / Manual Testing',
      'Automation Testing (Selenium / Cypress)',
      'Embedded Systems Engineer',
      'Game Developer (Unity / Unreal)',
      'Blockchain / Web3 Developer',
      'Database Administrator (DBA)',
      'System Administrator',
      'Software Architect',
      'Engineering Manager / Tech Lead',
      'Competitive Programming / DSA Round',
      'System Design Round',
    ],
  },
  {
    category: 'Data, AI & Analytics',
    roles: [
      'Data Analyst',
      'Data Scientist',
      'Data Engineer',
      'Machine Learning Engineer',
      'AI / Prompt Engineer',
      'NLP Engineer',
      'Computer Vision Engineer',
      'Business Intelligence (Power BI / Tableau)',
      'MIS / Excel Analyst',
      'Research Scientist',
    ],
  },
  {
    category: 'Security & Networking',
    roles: [
      'Cybersecurity Analyst',
      'Ethical Hacker / Penetration Tester',
      'SOC Analyst',
      'Network Engineer',
      'IT Support / Helpdesk',
    ],
  },
  {
    category: 'Design & Creative',
    roles: [
      'UI/UX Designer',
      'Graphic Designer',
      'Motion Graphics / Animator',
      'Video Editor',
      '3D Artist / Modeler',
      'Game Designer',
      'Photographer / Videographer',
      'Product Designer',
      'Interior Designer',
      'Fashion Designer',
    ],
  },
  {
    category: 'Marketing & Content',
    roles: [
      'SEO Specialist',
      'Content Writer',
      'Copywriter',
      'Technical Writer',
      'Creative / Script Writer',
      'Social Media Manager',
      'Digital Marketing Executive',
      'Performance Marketing (Google Ads / Meta Ads)',
      'Email Marketing',
      'Influencer Marketing',
      'Brand Manager',
      'Public Relations (PR)',
      'Content Strategist',
      'Community Manager',
      'Affiliate Marketing',
    ],
  },
  {
    category: 'Sales & Business',
    roles: [
      'Sales Executive',
      'Business Development Executive (BDE)',
      'Inside Sales / Telecaller',
      'Account Manager',
      'Customer Success Manager',
      'Customer Support (Voice / Chat)',
      'Pre-Sales Consultant',
      'Retail / Store Manager',
      'Real Estate Agent',
      'Insurance Advisor',
    ],
  },
  {
    category: 'HR & Management',
    roles: [
      'HR Executive / Generalist',
      'Talent Acquisition / Recruiter',
      'HR Business Partner',
      'Payroll & Compensation',
      'Learning & Development (L&D)',
      'Project Manager',
      'Product Manager',
      'Program Manager',
      'Scrum Master / Agile Coach',
      'Business Analyst',
      'Operations Manager',
      'Management Trainee / MBA Fresher',
    ],
  },
  {
    category: 'Finance & Legal',
    roles: [
      'Accountant',
      'Chartered Accountant (CA) / Audit',
      'Financial Analyst',
      'Investment Banking',
      'Tax Consultant',
      'Banking (PO / Clerk)',
      'Legal Associate',
      'Compliance Officer',
      'Company Secretary',
    ],
  },
  {
    category: 'Operations & Core Engineering',
    roles: [
      'Supply Chain / Logistics',
      'Procurement / Purchase',
      'Mechanical Engineer',
      'Civil Engineer',
      'Electrical Engineer',
      'Electronics Engineer',
      'Chemical Engineer',
      'Manufacturing / Production',
      'Quality Control (QC)',
    ],
  },
  {
    category: 'Education, Healthcare & Others',
    roles: [
      'Teacher / Tutor (School Subjects)',
      'Ed-Tech Counselor',
      'Academic Counselor (Study Abroad / MBBS)',
      'Nurse / Healthcare Staff',
      'Pharmacist',
      'Medical Representative',
      'Hospital Administration',
      'Hospitality / Hotel Management',
      'Airline / Cabin Crew',
      'Government Exam Interviews (UPSC / SSC / State PSC)',
    ],
  },
  {
    category: 'Non-job Interviews',
    roles: [
      'College Admission Interview',
      'Study Abroad / Visa Interview',
      'MBA / Masters Interview',
      'Scholarship Interview',
      'Startup Founder / Investor Pitch Practice',
      'Freelancer Client Interview',
      'English Communication / HR Round Practice',
      'Internship Interview',
    ],
  },
];

export const CATEGORY_ROLE_DEFAULTS: Record<string, RoleDefaultSpec> = {
  'Frontend Developer (React / Angular / Vue)': {
    skills: 'React, TypeScript, JavaScript, CSS3, HTML5, REST APIs, Git',
    jd: 'Seeking a frontend developer proficient in modern JavaScript/TypeScript and frameworks (React, Angular, or Vue). Focus on responsive UI design, component state management, web performance, and API integration.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript',
  },
  'Backend Developer (Node.js / Java / Python / Go)': {
    skills: 'Node.js, Python, Java, SQL, REST APIs, Docker, Git',
    jd: 'Looking for a backend software engineer to design and maintain scalable server-side APIs, database schemas, authentication systems, and microservices.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript,python,sql',
  },
  'Full Stack Developer': {
    skills: 'JavaScript, TypeScript, React, Node.js, SQL, REST APIs, Git, Docker',
    jd: 'Looking for a full-stack engineer who can develop backend services and modern frontend applications. Focus on end-to-end data flow, database schemas, and clean modular code.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript,python,sql',
  },
  'Competitive Programming / DSA Round': {
    skills: 'Data Structures, Algorithms, Dynamic Programming, Graphs, Trees, Big-O Complexity',
    jd: 'Rigorous algorithmic evaluation focusing on data structures, time and space complexity analysis, edge case handling, and optimal code execution.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'javascript,python,cpp,java',
    dsa: true,
  },
  'System Design Round': {
    skills:
      'High-Level Design, Distributed Systems, Microservices, Caching, Load Balancing, SQL/NoSQL',
    jd: 'Technical architecture round evaluating scalability, data partitioning, trade-offs between consistency and availability (CAP theorem), and API specifications.',
    tools: { terminal: 0, word: 1, resume: 1 },
  },
  'Data Analyst': {
    skills: 'SQL, Excel, Power BI, Tableau, Python, Data Cleaning, Metrics & KPIs',
    jd: 'Analyze business datasets to identify trends, create actionable executive dashboards, optimize reporting pipelines, and communicate data-driven insights.',
    tools: { terminal: 1, word: 1, resume: 1 },
    langs: 'sql,python',
  },
  'Data Scientist': {
    skills: 'Python, Machine Learning, Statistics, Pandas, Scikit-Learn, SQL, Data Modeling',
    jd: 'Develop predictive models, conduct statistical hypothesis testing, extract insights from structured and unstructured data, and deploy ML models into production.',
    tools: { terminal: 1, word: 0, resume: 1 },
    langs: 'python,sql',
  },
  'Product Manager': {
    skills:
      'Product Roadmapping, User Stories, PRD Documentation, Feature Prioritization, Agile Methodologies',
    jd: 'Define product vision and roadmap, write comprehensive PRDs, prioritize feature backlogs, and collaborate with engineering and design to deliver high-impact products.',
    tools: { terminal: 0, word: 1, resume: 1 },
  },
};

export const CATEGORY_DEFAULT_SKILLS: Record<string, string> = {
  'Software & Tech':
    'Problem Solving, Algorithms, Clean Code, Git, Software Architecture, Debugging',
  'Data, AI & Analytics': 'Python, SQL, Data Analysis, Machine Learning, Statistics, Data Modeling',
  'Security & Networking': 'Network Protocols, Cybersecurity, Firewalls, Threat Analysis, Linux',
  'Design & Creative':
    'UI/UX Principles, Figma, Adobe Suite, Visual Design, User Research, Prototyping',
  'Marketing & Content':
    'SEO, Content Strategy, Social Media Marketing, Copywriting, Campaign Analytics',
  'Sales & Business':
    'Client Communication, Negotiation, Lead Generation, CRM, Presentation, Closing',
  'HR & Management':
    'Talent Sourcing, Behavioral Screening, Employee Relations, Communication, HR Policy',
  'Finance & Legal':
    'Financial Modeling, Accounting, Auditing, Compliance, Taxation, Excel & Reporting',
  'Operations & Core Engineering':
    'Engineering Principles, Process Optimization, Quality Control, CAD, Safety Standards',
  'Education, Healthcare & Others':
    'Subject Knowledge, Clinical/Pedagogical Skills, Communication, Documentation',
  'Non-job Interviews':
    'Personal Background, Problem Solving, Motivation & Goals, Communication, Situational Judgment',
};

const roleSkills: Record<string, string> = {
  'Mobile App Developer (Android / iOS / Flutter / React Native)':
    'Mobile layouts, Offline sync, App lifecycle, Device testing, Crash reporting',
  'DevOps Engineer':
    'CI/CD, Deployment rollback, Infrastructure as code, Observability, Container builds',
  'Cloud Engineer (AWS / Azure / GCP)':
    'Cloud networking, Access control, Backup recovery, Cost monitoring, Autoscaling',
  'Site Reliability Engineer (SRE)':
    'Incident response, Service level objectives, Observability, Capacity planning, Error budgets',
  'QA / Manual Testing':
    'Test design, Regression testing, Defect reporting, Boundary cases, Exploratory testing',
  'Automation Testing (Selenium / Cypress)':
    'Test automation, Test isolation, Browser selectors, Flaky tests, CI/CD',
  'Embedded Systems Engineer':
    'Firmware, Interrupts, Memory limits, Device drivers, Hardware debugging',
  'Game Developer (Unity / Unreal)':
    'Game physics, Frame time, Game state, Collision detection, Asset loading',
  'Blockchain / Web3 Developer':
    'Contract testing, Transaction lifecycle, Wallet integration, Event indexing, User permissions',
  'Database Administrator (DBA)':
    'SQL, Backup recovery, Database monitoring, Indexing, Replication',
  'System Administrator':
    'Linux, Access management, System backups, Patch management, System monitoring',
  'Software Architect':
    'Architecture decisions, Service boundaries, Data consistency, Scalability, Reliability',
  'Engineering Manager / Tech Lead':
    'Engineering delivery, Mentoring, Prioritization, Technical debt, Team feedback',
  'Data Engineer': 'Data pipelines, SQL, Schema evolution, Data quality, Batch processing',
  'Machine Learning Engineer':
    'Model deployment, Training pipelines, Model monitoring, Feature engineering, Inference latency',
  'AI / Prompt Engineer':
    'Prompt design, Evaluation datasets, Retrieval quality, Model safety, Response testing',
  'NLP Engineer':
    'Text preprocessing, Tokenization, Language models, Annotation quality, Error analysis',
  'Computer Vision Engineer':
    'Image preprocessing, Object detection, Data augmentation, Image annotation, Model evaluation',
  'Business Intelligence (Power BI / Tableau)':
    'Dashboard design, Data modeling, KPI definitions, Report refresh, Data validation',
  'MIS / Excel Analyst':
    'Excel, Pivot tables, Data reconciliation, Report automation, Spreadsheet validation',
  'Research Scientist':
    'Research design, Hypothesis testing, Experimental controls, Reproducibility, Literature review',
  'Cybersecurity Analyst':
    'Security monitoring, Incident triage, Access reviews, Risk assessment, Incident reporting',
  'Ethical Hacker / Penetration Tester':
    'Written authorization, Scope management, Test safety, Remediation reporting, Evidence handling',
  'SOC Analyst': 'Alert triage, Log analysis, Incident escalation, False positives, Shift handover',
  'Network Engineer':
    'Routing, Network monitoring, Connectivity diagnosis, Network segmentation, Network capacity',
  'IT Support / Helpdesk':
    'Ticket triage, Device setup, User support, Access requests, Troubleshooting',
  'UI/UX Designer': 'User research, Wireframes, Prototyping, Usability testing, Accessibility',
  'Graphic Designer':
    'Typography, Color contrast, Layout design, Brand guidelines, Print production',
  'Motion Graphics / Animator': 'Storyboards, Keyframes, Motion timing, Compositing, Rendering',
  'Video Editor': 'Video pacing, Footage selection, Audio sync, Color grading, Video export',
  '3D Artist / Modeler': 'Topology, UV mapping, Texturing, Lighting, Render optimization',
  'Game Designer': 'Game mechanics, Level design, Player feedback, Game balance, Playtesting',
  'Photographer / Videographer':
    'Camera settings, Composition, Lighting, Shot planning, Media backup',
  'Product Designer':
    'Product discovery, Interaction design, Design systems, Prototyping, Product usability',
  'Interior Designer':
    'Space planning, Material selection, Lighting design, Client brief, Project budget',
  'Fashion Designer':
    'Garment construction, Fabric selection, Pattern making, Fit testing, Collection planning',
  'SEO Specialist':
    'Search intent, Technical SEO, Keyword research, Internal linking, Organic traffic',
  'Content Writer':
    'Audience research, Article structure, Fact checking, Editorial voice, Content editing',
  Copywriter: 'Brand voice, Headlines, Calls to action, Copy testing, Value proposition',
  'Technical Writer':
    'API documentation, User guides, Information architecture, Technical accuracy, Versioning',
  'Creative / Script Writer':
    'Character development, Dialogue, Narrative structure, Script pacing, Script revision',
  'Social Media Manager':
    'Content calendar, Community engagement, Social analytics, Platform strategy, Brand voice',
  'Digital Marketing Executive':
    'Campaign planning, Audience targeting, Conversion tracking, Channel selection, Campaign reporting',
  'Performance Marketing (Google Ads / Meta Ads)':
    'Ad targeting, Budget allocation, Conversion tracking, Creative testing, Return on ad spend',
  'Email Marketing':
    'Email segmentation, Deliverability, Subject lines, Email automation, Consent management',
  'Influencer Marketing':
    'Creator selection, Campaign briefs, Audience fit, Sponsorship disclosure, Campaign measurement',
  'Brand Manager':
    'Brand positioning, Consumer research, Brand consistency, Product launches, Brand awareness',
  'Public Relations (PR)':
    'Media relations, Press releases, Crisis communication, Spokesperson preparation, Media monitoring',
  'Content Strategist':
    'Content audit, Audience personas, Editorial planning, Content distribution, Content metrics',
  'Community Manager':
    'Community guidelines, Moderation, Member engagement, Conflict resolution, Community feedback',
  'Affiliate Marketing':
    'Affiliate recruitment, Commission structure, Referral tracking, Partner performance, Attribution',
  'Sales Executive':
    'Lead qualification, Sales discovery, Objection handling, Negotiation, Closing',
  'Business Development Executive (BDE)':
    'Prospect research, Outreach, Partnership development, Pipeline management, Lead qualification',
  'Inside Sales / Telecaller':
    'Call opening, Customer needs, Objection handling, Call documentation, Follow-up',
  'Account Manager':
    'Account planning, Client communication, Renewals, Upselling, Relationship management',
  'Customer Success Manager':
    'Customer onboarding, Product adoption, Churn prevention, Customer health, Success planning',
  'Customer Support (Voice / Chat)':
    'Ticket handling, Empathy, Issue resolution, Escalation, Response quality',
  'Pre-Sales Consultant':
    'Requirements discovery, Product demos, Solution fit, Technical proposals, Proof of concept',
  'Retail / Store Manager':
    'Inventory control, Store operations, Staff scheduling, Customer service, Merchandising',
  'Real Estate Agent':
    'Property listings, Buyer needs, Property viewings, Offer negotiation, Transaction coordination',
  'Insurance Advisor':
    'Needs assessment, Coverage options, Policy exclusions, Claims support, Client communication',
  'HR Executive / Generalist':
    'Employee onboarding, HR policies, Employee relations, Leave management, HR records',
  'Talent Acquisition / Recruiter':
    'Talent sourcing, Role intake, Interview planning, Candidate communication, Screening criteria',
  'HR Business Partner':
    'Workforce planning, Manager coaching, Employee engagement, Change management, HR metrics',
  'Payroll & Compensation':
    'Payroll reconciliation, Salary adjustments, Timesheets, Pay discrepancies, Payroll controls',
  'Learning & Development (L&D)':
    'Learning needs, Training design, Facilitation, Learning outcomes, Training evaluation',
  'Project Manager':
    'Project scope, Scheduling, Risk tracking, Stakeholder communication, Budget management',
  'Program Manager':
    'Program planning, Dependency management, Resource allocation, Governance, Benefits tracking',
  'Scrum Master / Agile Coach':
    'Sprint planning, Retrospectives, Team facilitation, Impediment removal, Agile metrics',
  'Business Analyst':
    'Requirements gathering, Process mapping, Stakeholder analysis, Acceptance criteria, Gap analysis',
  'Operations Manager':
    'Process improvement, Capacity planning, Operational KPIs, Staff allocation, Service delivery',
  'Management Trainee / MBA Fresher':
    'Business analysis, Teamwork, Problem solving, Prioritization, Learning agility',
  Accountant:
    'Journal entries, Bank reconciliation, Accounts payable, Month-end close, Financial statements',
  'Chartered Accountant (CA) / Audit':
    'Audit planning, Materiality, Audit evidence, Internal controls, Audit reporting',
  'Financial Analyst':
    'Financial modeling, Forecasting, Variance analysis, Financial statements, Valuation',
  'Investment Banking':
    'Company valuation, Comparable companies, Financial modeling, Due diligence, Deal execution',
  'Tax Consultant':
    'Tax documentation, Filing deadlines, Tax research, Reconciliation, Client communication',
  'Banking (PO / Clerk)':
    'Customer verification, Cash reconciliation, Account services, Transaction discrepancies, Branch operations',
  'Legal Associate':
    'Legal research, Contract review, Case preparation, Legal drafting, Client confidentiality',
  'Compliance Officer':
    'Regulatory monitoring, Compliance reviews, Risk assessment, Policy implementation, Issue escalation',
  'Company Secretary':
    'Corporate governance, Board meetings, Meeting minutes, Statutory records, Filing deadlines',
  'Supply Chain / Logistics':
    'Demand planning, Inventory management, Shipment tracking, Warehouse operations, Delivery delays',
  'Procurement / Purchase':
    'Supplier selection, Purchase orders, Cost analysis, Vendor negotiation, Supplier performance',
  'Mechanical Engineer': 'Mechanical design, Material selection, Tolerances, CAD, Failure analysis',
  'Civil Engineer':
    'Site planning, Structural drawings, Material testing, Construction quality, Project estimation',
  'Electrical Engineer':
    'Circuit design, Load analysis, Electrical safety, Power distribution, Maintenance planning',
  'Electronics Engineer':
    'Circuit testing, PCB layout, Signal integrity, Component selection, Prototype debugging',
  'Chemical Engineer':
    'Process control, Mass balance, Heat transfer, Process safety, Production efficiency',
  'Manufacturing / Production':
    'Production planning, Line balancing, Equipment downtime, Lean manufacturing, Defect reduction',
  'Quality Control (QC)':
    'Sampling, Inspection methods, Root cause analysis, Corrective action, Quality documentation',
  'Teacher / Tutor (School Subjects)':
    'Lesson planning, Student engagement, Assessment design, Differentiated instruction, Learning feedback',
  'Ed-Tech Counselor':
    'Course selection, Learner needs, Enrollment support, Student follow-up, Learning goals',
  'Academic Counselor (Study Abroad / MBBS)':
    'University selection, Application timelines, Document review, Student guidance, Admissions planning',
  'Nurse / Healthcare Staff':
    'Patient handover, Clinical documentation, Care coordination, Patient privacy, Escalation',
  Pharmacist:
    'Prescription review, Medication safety, Stock control, Patient counseling, Pharmacy records',
  'Medical Representative':
    'Product knowledge, Ethical promotion, Territory planning, Clinician communication, Visit reporting',
  'Hospital Administration':
    'Patient flow, Staff scheduling, Hospital records, Service quality, Resource planning',
  'Hospitality / Hotel Management':
    'Guest service, Reservations, Housekeeping coordination, Complaint handling, Hotel operations',
  'Airline / Cabin Crew':
    'Passenger communication, Cabin readiness, Crew coordination, Service recovery, Passenger assistance',
  'Government Exam Interviews (UPSC / SSC / State PSC)':
    'Public administration, Ethical judgment, Policy analysis, Citizen service, Current affairs',
  'College Admission Interview':
    'Academic interests, Course motivation, Study habits, Extracurricular learning, College goals',
  'Study Abroad / Visa Interview':
    'Study plans, Course selection, Academic preparation, Study goals, Cultural adaptation',
  'MBA / Masters Interview':
    'Career goals, Program fit, Leadership experience, Teamwork, Academic readiness',
  'Scholarship Interview':
    'Academic goals, Community impact, Scholarship motivation, Learning achievements, Future plans',
  'Startup Founder / Investor Pitch Practice':
    'Customer problem, Market validation, Business model, Unit economics, Product traction',
  'Freelancer Client Interview':
    'Project brief, Client communication, Deliverables, Scope changes, Timeline estimation',
  'English Communication / HR Round Practice':
    'Clear explanations, Active listening, Conversation skills, Professional vocabulary, Constructive feedback',
  'Internship Interview':
    'Learning goals, Project experience, Teamwork, Time management, Receiving feedback',
};

export function getDefaultsForRole(roleTitle: string, category: string): RoleDefaultSpec {
  const exact = CATEGORY_ROLE_DEFAULTS[roleTitle];
  if (exact) return exact;
  const skills =
    roleSkills[roleTitle] ||
    CATEGORY_DEFAULT_SKILLS[category] ||
    CATEGORY_DEFAULT_SKILLS['Software & Tech'];
  const isTech = category === 'Software & Tech' || category === 'Data, AI & Analytics';
  return {
    skills,
    jd: `Comprehensive AI assessment for ${roleTitle}. Evaluates practical competency in ${skills} alongside real-world scenario reasoning and communication clarity.`,
    tools: { terminal: isTech ? 1 : 0, word: isTech ? 0 : 1, resume: 1 },
    langs: isTech ? 'javascript,python,sql' : '',
  };
}

export const DEFAULT_DURATION_TIERS: DurationTier[] = [
  {
    minutes: 10,
    priceUsd: 0.5,
    label: '10 Min',
    subtitle: 'Rapid Screening',
    desc: 'Short initial filter round',
  },
  {
    minutes: 20,
    priceUsd: 0.75,
    label: '20 Min',
    subtitle: 'Core Technical',
    desc: 'Standard technical filter',
  },
  {
    minutes: 30,
    priceUsd: 1.0,
    label: '30 Min',
    subtitle: 'Standard Full Round',
    desc: 'Balanced Q&A + Coding',
  },
  {
    minutes: 40,
    priceUsd: 1.25,
    label: '40 Min',
    subtitle: 'Architecture & System',
    desc: 'Deep dive + System concepts',
  },
  {
    minutes: 50,
    priceUsd: 1.5,
    label: '50 Min',
    subtitle: 'Staff / Senior',
    desc: 'Advanced engineering assessment',
  },
  {
    minutes: 60,
    priceUsd: 1.75,
    label: '60 Min',
    subtitle: 'Master 1-Hour',
    desc: 'Full length evaluation round',
  },
];

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'monthly_1',
    label: 'Plus',
    months: 1,
    priceUsd: 49,
    includedInterviews: 150,
    popular: false,
    savingsLabel: null,
    subtitle: 'Individual hiring',
  },
  {
    id: 'monthly_2',
    label: '2 Months',
    months: 2,
    priceUsd: 79,
    includedInterviews: 280,
    popular: false,
    savingsLabel: 'Save $19',
    subtitle: 'Growing startup',
  },
  {
    id: 'quarterly',
    label: 'Pro',
    months: 3,
    priceUsd: 109,
    includedInterviews: 420,
    popular: false,
    savingsLabel: 'Save $38',
    subtitle: 'Quarterly hiring',
  },
  {
    id: 'biannual',
    label: '6 Months',
    months: 6,
    priceUsd: 219,
    includedInterviews: 900,
    popular: true,
    savingsLabel: 'Save $75 (Popular)',
    subtitle: 'Recruiting agency',
  },
  {
    id: 'annual',
    label: '1 Year',
    months: 12,
    priceUsd: 399,
    includedInterviews: 1800,
    popular: false,
    savingsLabel: 'Save $189 (Best Value)',
    subtitle: 'Enterprise scale',
  },
];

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
  { key: 'job', label: 'Full-Time Job Hiring', desc: 'Screen candidates for permanent engineering or domain roles.' },
  { key: 'internship', label: 'Internship Assessment', desc: 'Evaluate foundational skills and learning agility for interns.' },
  { key: 'campus', label: 'Campus Placement Drive', desc: 'High-volume batch screening for college placement seasons.' },
  { key: 'freelance', label: 'Freelance / Contractor', desc: 'Validate domain readiness before contractor onboarding.' },
  { key: 'trainee', label: 'Apprenticeship / Trainee', desc: 'Assess entry-level aptitude, communication, and core concepts.' },
  { key: 'promotion', label: 'Internal Promotion', desc: 'Objective benchmark for senior advancement or role moves.' },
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

export const ROLE_PRESETS: Record<string, { label: string; title: string; skills: string; jd: string }> = {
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
    skills: 'High-Level Design, Distributed Systems, Microservices, Caching, Load Balancing, SQL/NoSQL',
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
    skills: 'Product Roadmapping, User Stories, PRD Documentation, Feature Prioritization, Agile Methodologies',
    jd: 'Define product vision and roadmap, write comprehensive PRDs, prioritize feature backlogs, and collaborate with engineering and design to deliver high-impact products.',
    tools: { terminal: 0, word: 1, resume: 1 },
  },
};

export const CATEGORY_DEFAULT_SKILLS: Record<string, string> = {
  'Software & Tech': 'Problem Solving, Algorithms, Clean Code, Git, Software Architecture, Debugging',
  'Data, AI & Analytics': 'Python, SQL, Data Analysis, Machine Learning, Statistics, Data Modeling',
  'Security & Networking': 'Network Protocols, Cybersecurity, Firewalls, Threat Analysis, Linux',
  'Design & Creative': 'UI/UX Principles, Figma, Adobe Suite, Visual Design, User Research, Prototyping',
  'Marketing & Content': 'SEO, Content Strategy, Social Media Marketing, Copywriting, Campaign Analytics',
  'Sales & Business': 'Client Communication, Negotiation, Lead Generation, CRM, Presentation, Closing',
  'HR & Management': 'Talent Sourcing, Behavioral Screening, Employee Relations, Communication, HR Policy',
  'Finance & Legal': 'Financial Modeling, Accounting, Auditing, Compliance, Taxation, Excel & Reporting',
  'Operations & Core Engineering': 'Engineering Principles, Process Optimization, Quality Control, CAD, Safety Standards',
  'Education, Healthcare & Others': 'Subject Knowledge, Clinical/Pedagogical Skills, Communication, Documentation',
  'Non-job Interviews': 'Personal Background, Problem Solving, Motivation & Goals, Communication, Situational Judgment',
};

export function getDefaultsForRole(roleTitle: string, category: string): RoleDefaultSpec {
  const exact = CATEGORY_ROLE_DEFAULTS[roleTitle];
  if (exact) return exact;
  const skills = CATEGORY_DEFAULT_SKILLS[category] || CATEGORY_DEFAULT_SKILLS['Software & Tech'];
  const isTech = category === 'Software & Tech' || category === 'Data, AI & Analytics';
  return {
    skills,
    jd: `Comprehensive AI assessment for ${roleTitle}. Evaluates practical competency in ${skills} alongside real-world scenario reasoning and communication clarity.`,
    tools: { terminal: isTech ? 1 : 0, word: isTech ? 0 : 1, resume: 1 },
    langs: isTech ? 'javascript,python,sql' : '',
  };
}

export const DEFAULT_DURATION_TIERS: DurationTier[] = [
  { minutes: 10, priceUsd: 0.5, label: '10 Min', subtitle: 'Rapid Screening', desc: 'Short initial filter round' },
  { minutes: 20, priceUsd: 0.75, label: '20 Min', subtitle: 'Core Technical', desc: 'Standard technical filter' },
  { minutes: 30, priceUsd: 1.0, label: '30 Min', subtitle: 'Standard Full Round', desc: 'Balanced Q&A + Coding' },
  { minutes: 40, priceUsd: 1.25, label: '40 Min', subtitle: 'Architecture & System', desc: 'Deep dive + System concepts' },
  { minutes: 50, priceUsd: 1.5, label: '50 Min', subtitle: 'Staff / Senior', desc: 'Advanced engineering assessment' },
  { minutes: 60, priceUsd: 1.75, label: '60 Min', subtitle: 'Master 1-Hour', desc: 'Full length evaluation round' },
];

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  { id: 'monthly_1', label: '1 Month', months: 1, priceUsd: 49, includedInterviews: 150, popular: false, savingsLabel: null, subtitle: 'Individual hiring' },
  { id: 'monthly_2', label: '2 Months', months: 2, priceUsd: 79, includedInterviews: 280, popular: false, savingsLabel: 'Save $19', subtitle: 'Growing startup' },
  { id: 'quarterly', label: '3 Months', months: 3, priceUsd: 109, includedInterviews: 420, popular: false, savingsLabel: 'Save $38', subtitle: 'Quarterly hiring' },
  { id: 'biannual', label: '6 Months', months: 6, priceUsd: 219, includedInterviews: 900, popular: true, savingsLabel: 'Save $75 (Popular)', subtitle: 'Recruiting agency' },
  { id: 'annual', label: '1 Year', months: 12, priceUsd: 399, includedInterviews: 1800, popular: false, savingsLabel: 'Save $189 (Best Value)', subtitle: 'Enterprise scale' },
];

import {
  ArrowRight,
  Layers,
  CodeXml,
  ChartNoAxesCombined,
  ShieldCheck,
  PenTool,
  Megaphone,
  Handshake,
  Users,
  Scale,
  Cog,
  GraduationCap,
  MessagesSquare,
  type LucideIcon,
} from 'lucide-react';
import MagicBento from '@/components/reactbits/MagicBento';
import { getDefaultsForRole, ROLE_CATEGORIES } from '@/data/roleCatalog';

const categoryIcons: Record<string, LucideIcon> = {
  'Software & Tech': CodeXml,
  'Data, AI & Analytics': ChartNoAxesCombined,
  'Security & Networking': ShieldCheck,
  'Design & Creative': PenTool,
  'Marketing & Content': Megaphone,
  'Sales & Business': Handshake,
  'HR & Management': Users,
  'Finance & Legal': Scale,
  'Operations & Core Engineering': Cog,
  'Education, Healthcare & Others': GraduationCap,
  'Non-job Interviews': MessagesSquare,
};

export type Template = { title: string; category: string };
export const templates = ROLE_CATEGORIES.flatMap(({ category, roles }) =>
  roles.map((title) => ({ title, category })),
);

export function RoleTemplates({
  items,
  onChoose,
  columns = 2,
  action = 'Use template',
  examples,
}: {
  items: Template[];
  onChoose: (item: Template) => void;
  columns?: number;
  action?: string;
  examples?: Record<string, string>;
}) {
  if (!items.length)
    return (
      <p className="r1-card p-5" role="status">
        No matching roles. Try another industry or search term.
      </p>
    );
  return (
    <MagicBento
      columns={columns}
      minCellWidth={285}
      autoHeight
      rowHeight={176}
      gap={16}
      radius={12}
      interactive
      intro={false}
      textAutoHide={false}
      items={items.map((item) => {
        const { category, title } = item;
        const Icon = categoryIcons[category] ?? Layers;
        const skills = getDefaultsForRole(title, category).skills;
        return {
          id: category + '-' + title,
          content: (
            <article className="fh-template">
              <span>
                <Icon size={20} aria-hidden="true" />
                {category}
              </span>
              <h3>{title}</h3>
              <p>{examples?.[title] ? <>“{examples[title]}”</> : skills}</p>
              <button
                type="button"
                aria-label={action + ' for ' + title}
                onClick={() => onChoose(item)}
              >
                {action} <ArrowRight size={16} />
              </button>
            </article>
          ),
        };
      })}
    />
  );
}

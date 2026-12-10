import { AudioLines, BriefcaseBusiness, ChartNoAxesColumnIncreasing, Check, Link2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { MagicBentoPanel } from '@/components/reactbits/MagicBento';

const stages = [
  { label: 'Choose skills and questions', icon: BriefcaseBusiness },
  { label: 'Send an interview link', icon: Link2 },
  { label: 'Review the scorecard', icon: ChartNoAxesColumnIncreasing },
] as const;

export function InterviewWorkflow({ compact = false }: { compact?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <ol aria-label="Interview workflow" className={compact ? 'r1-workflow r1-workflow-compact' : 'r1-workflow'}>
      {stages.map(({ label, icon: Icon }, index) => (
        <li key={label}>
          <MagicBentoPanel radius={14} bodyClassName="r1-workflow-step">
            <Icon size={22} aria-hidden="true" />
            <strong>{label}</strong>
            {!compact && (
              <motion.div className="r1-workflow-preview" initial={reduce ? false : { y: 6 }}
                whileInView={{ y: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.06 }}>
                {index === 0 && ['Role skills', 'Communication'].map(skill => (
                  <div className="r1-workflow-row" key={skill}><Check size={16} />{skill}</div>
                ))}
                {index === 1 && <>
                  <div className="r1-workflow-row"><Link2 size={16} />Interview link</div>
                  <div className="r1-workflow-row"><AudioLines size={16} />Voice interview</div>
                </>}
                {index === 2 && <>
                  <span>Sample skills breakdown</span>
                  <div aria-hidden="true" className="r1-mini-bars"><i /><i /><i /></div>
                </>}
              </motion.div>
            )}
          </MagicBentoPanel>
        </li>
      ))}
    </ol>
  );
}

import { useState } from 'react';
import { HowItWorksSection } from './HowItWorksSection';
import { InterviewDemoSection } from './InterviewDemoSection';
import { FeatureTree } from './FeatureTree';
import { WorkspaceTour } from './WorkspaceTour';
import { CapabilitiesSection } from './CapabilitiesSection';

export function InterviewStory() {
  const [tour, setTour] = useState<'people' | 'skills' | 'notes' | 'manual'>('people');
  return (
    <>
      <HowItWorksSection />
      <div id="inside-interview">
        <InterviewDemoSection />
      </div>
      <FeatureTree
        onExplore={(index) => {
          if (index === 7 || index === 8) {
            setTour(index === 8 ? 'notes' : 'people');
          }
        }}
      />
      <div id="workspace-tour">
        <WorkspaceTour view={tour} setView={setTour} />
      </div>
      <div id="capabilities">
        <CapabilitiesSection />
      </div>
    </>
  );
}

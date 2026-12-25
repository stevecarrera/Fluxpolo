import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

interface FeatureTourProps {
  onComplete: () => void;
  onSkip: () => void;
}

interface TourStep {
  selector: string;
  title: string;
  description: string;
  position: 'top' | 'bottom' | 'left' | 'right';
}

const tourSteps: TourStep[] = [
  {
    selector: '[data-tour="game-selector"]',
    title: "Create and Select Games",
    description: "Start by creating a new game or selecting an existing one. All your stats are organized by game.",
    position: 'bottom'
  },
  {
    selector: '[data-tour="period-selector"]',
    title: "Track by Period",
    description: "Select which quarter or period you're currently tracking. Stats are automatically saved per period.",
    position: 'bottom'
  },
  {
    selector: '[data-tour="player-grid"]',
    title: "Tap Players to Record Stats",
    description: "Tap any player's tile to open their stat pad and quickly record their actions during the game.",
    position: 'top'
  },
  {
    selector: '[data-tour="stat-summary"]',
    title: "View Live Stats",
    description: "Track 6v5 and 5v6 stats in real-time. All stats are saved automatically and can be reviewed anytime.",
    position: 'top'
  }
];

export function FeatureTour({ onComplete, onSkip }: FeatureTourProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 });
  const [spotlightPosition, setSpotlightPosition] = useState({ top: 0, left: 0, width: 0, height: 0 });
  const [elementsReady, setElementsReady] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  // Check if all tour elements exist on the page
  const checkElementsExist = () => {
    const allExist = tourSteps.every(step => {
      const element = document.querySelector(step.selector);
      return element !== null;
    });
    return allExist;
  };

  // Wait for elements to appear with timeout
  useEffect(() => {
    const maxRetries = 10; // 10 retries = 3 seconds
    const retryDelay = 300;

    const checkInterval = setInterval(() => {
      if (checkElementsExist()) {
        setElementsReady(true);
        clearInterval(checkInterval);
      } else if (retryCount >= maxRetries) {
        // Elements not found after timeout - show fallback
        clearInterval(checkInterval);
      } else {
        setRetryCount(prev => prev + 1);
      }
    }, retryDelay);

    return () => clearInterval(checkInterval);
  }, [retryCount]);

  useEffect(() => {
    if (elementsReady) {
      updatePositions();
      window.addEventListener('resize', updatePositions);
      return () => window.removeEventListener('resize', updatePositions);
    }
  }, [currentStep, elementsReady]);

  const updatePositions = () => {
    const step = tourSteps[currentStep];
    const element = document.querySelector(step.selector);
    
    if (element) {
      const rect = element.getBoundingClientRect();
      
      // Update spotlight
      setSpotlightPosition({
        top: rect.top - 8,
        left: rect.left - 8,
        width: rect.width + 16,
        height: rect.height + 16
      });

      // Update tooltip position
      let top = 0;
      let left = 0;
      
      switch (step.position) {
        case 'bottom':
          top = rect.bottom + 16;
          left = rect.left + rect.width / 2;
          break;
        case 'top':
          top = rect.top - 16;
          left = rect.left + rect.width / 2;
          break;
        case 'left':
          top = rect.top + rect.height / 2;
          left = rect.left - 16;
          break;
        case 'right':
          top = rect.top + rect.height / 2;
          left = rect.right + 16;
          break;
      }
      
      setTooltipPosition({ top, left });
    } else {
      // Element not found, center the tooltip
      setTooltipPosition({ top: window.innerHeight / 2, left: window.innerWidth / 2 });
    }
  };

  const handleNext = () => {
    if (currentStep < tourSteps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      onComplete();
    }
  };

  const handleSkip = () => {
    onSkip();
  };

  const step = tourSteps[currentStep];

  // Show fallback UI if elements aren't ready after timeout
  if (!elementsReady && retryCount >= 10) {
    return (
      <>
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-[100]" />
        <div className="fixed inset-0 z-[102] flex items-center justify-center p-4">
          <div className="bg-card border rounded-lg shadow-lg p-6 max-w-md">
            <h3 className="font-semibold text-lg mb-2">Setup Required</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Create your first game to see the guided tour and unlock all features.
            </p>
            <div className="flex gap-2">
              <Button onClick={handleSkip} variant="outline" className="flex-1">
                Skip Tour
              </Button>
              <Button onClick={handleSkip} className="flex-1">
                Got It
              </Button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Don't show anything until elements are ready
  if (!elementsReady) {
    return null;
  }

  return (
    <>
      {/* Dark overlay */}
      <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-[100]" />
      
      {/* Spotlight */}
      <div 
        className="fixed z-[101] rounded-lg ring-4 ring-primary/50 pointer-events-none transition-all duration-300"
        style={{
          top: `${spotlightPosition.top}px`,
          left: `${spotlightPosition.left}px`,
          width: `${spotlightPosition.width}px`,
          height: `${spotlightPosition.height}px`,
        }}
      />
      
      {/* Tooltip */}
      <div 
        className="fixed z-[102] bg-card border rounded-lg shadow-lg p-4 max-w-sm transition-all duration-300"
        style={{
          top: step.position === 'top' ? `${tooltipPosition.top}px` : undefined,
          bottom: step.position === 'bottom' ? `calc(100vh - ${tooltipPosition.top}px)` : undefined,
          left: '50%',
          transform: 'translateX(-50%)',
        }}
      >
        <div className="flex items-start justify-between mb-2">
          <h3 className="font-semibold text-lg">{step.title}</h3>
          <Button 
            variant="ghost" 
            size="icon" 
            className="h-6 w-6 -mr-2 -mt-1"
            onClick={handleSkip}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        
        <p className="text-sm text-muted-foreground mb-4">{step.description}</p>
        
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            Step {currentStep + 1} of {tourSteps.length}
          </span>
          
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={handleSkip}>
              Skip Tour
            </Button>
            <Button size="sm" onClick={handleNext}>
              {currentStep < tourSteps.length - 1 ? 'Next' : 'Finish'}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

import { useState, useEffect } from 'react';

export type OnboardingStep = 'welcome' | 'team' | 'players' | 'tour' | 'complete';

interface OnboardingState {
  hasSeenWelcome: boolean;
  hasCreatedTeam: boolean;
  hasAddedPlayers: boolean;
  hasSeenTour: boolean;
  isComplete: boolean;
  lastUpdated: number;
}

const STORAGE_KEY = 'fluxpolo_onboarding';

const defaultState: OnboardingState = {
  hasSeenWelcome: false,
  hasCreatedTeam: false,
  hasAddedPlayers: false,
  hasSeenTour: false,
  isComplete: false,
  lastUpdated: Date.now(),
};

export function useOnboarding() {
  const [state, setState] = useState<OnboardingState>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return { ...defaultState, ...JSON.parse(stored) };
      }
    } catch (error) {
      console.error('Error loading onboarding state:', error);
    }
    return defaultState;
  });

  // Persist state changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error('Error saving onboarding state:', error);
    }
  }, [state]);

  const getCurrentStep = (): OnboardingStep => {
    if (state.isComplete) return 'complete';
    if (!state.hasSeenWelcome) return 'welcome';
    // Skip team step if somehow marked incomplete but shouldn't show
    if (!state.hasCreatedTeam) return 'team';
    if (!state.hasAddedPlayers) return 'players';
    if (!state.hasSeenTour) return 'tour';
    return 'complete';
  };

  // Helper to auto-complete team step if user already has a team
  const autoCompleteTeamStep = () => {
    if (!state.hasCreatedTeam) {
      setState(prev => ({
        ...prev,
        hasCreatedTeam: true,
        lastUpdated: Date.now(),
      }));
    }
  };

  const completeStep = (step: OnboardingStep) => {
    setState((prev) => {
      const updated = { ...prev, lastUpdated: Date.now() };
      
      switch (step) {
        case 'welcome':
          updated.hasSeenWelcome = true;
          break;
        case 'team':
          updated.hasCreatedTeam = true;
          break;
        case 'players':
          updated.hasAddedPlayers = true;
          break;
        case 'tour':
          updated.hasSeenTour = true;
          updated.isComplete = true;
          break;
        case 'complete':
          updated.isComplete = true;
          break;
      }
      
      return updated;
    });
  };

  const skipOnboarding = () => {
    setState({
      hasSeenWelcome: true,
      hasCreatedTeam: true,
      hasAddedPlayers: true,
      hasSeenTour: true,
      isComplete: true,
      lastUpdated: Date.now(),
    });
  };

  const resetOnboarding = () => {
    setState({ ...defaultState, lastUpdated: Date.now() });
  };

  const markAsComplete = () => {
    setState((prev) => ({
      ...prev,
      hasSeenWelcome: true,
      hasCreatedTeam: true,
      hasAddedPlayers: true,
      hasSeenTour: true,
      isComplete: true,
      lastUpdated: Date.now(),
    }));
  };

  return {
    currentStep: getCurrentStep(),
    isOnboardingComplete: state.isComplete,
    completeStep,
    skipOnboarding,
    resetOnboarding,
    markAsComplete,
    autoCompleteTeamStep,
    state,
  };
}

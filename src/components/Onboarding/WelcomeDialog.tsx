import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import fluxLogo from "@/assets/flux-logo-transparent.png";

interface WelcomeDialogProps {
  onComplete: () => void;
  onSkip: () => void;
}

export function WelcomeDialog({ onComplete, onSkip }: WelcomeDialogProps) {
  return (
    <Dialog open={true} onOpenChange={() => {}}>
      <DialogContent 
        className="sm:max-w-md"
        hideClose
        onEscapeKeyDown={(e) => e.preventDefault()} 
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="items-center space-y-4">
          <img src={fluxLogo} alt="FluxPolo" className="h-16 w-auto" />
          <DialogTitle className="text-2xl text-center">Welcome to FluxPolo! 🎉</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-6 py-4">
          <p className="text-center text-muted-foreground">
            Track water polo stats in real-time with ease. Let's get you set up in 3 quick steps:
          </p>
          
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold">
                1
              </div>
              <div>
                <h4 className="font-semibold">Create your team</h4>
                <p className="text-sm text-muted-foreground">Set up your team details</p>
              </div>
            </div>
            
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold">
                2
              </div>
              <div>
                <h4 className="font-semibold">Add your players</h4>
                <p className="text-sm text-muted-foreground">Build your roster</p>
              </div>
            </div>
            
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-semibold">
                3
              </div>
              <div>
                <h4 className="font-semibold">Start tracking stats</h4>
                <p className="text-sm text-muted-foreground">Learn how to use the app</p>
              </div>
            </div>
          </div>
          
          <div className="flex flex-col gap-2 pt-4">
            <Button onClick={onComplete} size="lg" className="w-full">
              Let's Go!
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

import { motion } from "framer-motion";

/**
 * Quiet placeholder for short loads inside the app. It matches the app
 * background, and the spinner only appears if the wait runs long, so a fast
 * load shows no flicker at all.
 */
export const AppLoadingScreen = () => (
  <div
    role="status"
    aria-busy="true"
    className="min-h-screen flex items-center justify-center bg-background"
  >
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.6, duration: 0.3 }}
      className="h-8 w-8 rounded-full border-4 border-primary border-t-transparent animate-spin"
    />
    <span className="sr-only">Loading</span>
  </div>
);

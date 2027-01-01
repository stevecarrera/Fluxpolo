import { useDocumentHead } from "@/hooks/useDocumentHead";

const NotFound = () => {
  useDocumentHead({
    title: "Page Not Found | FluxPolo",
    description: "The page you requested could not be found.",
    robots: "noindex, nofollow",
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-gray-600">Oops! Page not found</p>
        <a href="/" className="text-blue-500 underline hover:text-blue-700">
          Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;

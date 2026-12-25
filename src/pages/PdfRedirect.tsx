import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';

const PdfRedirect = () => {
  const { shortCode } = useParams<{ shortCode: string }>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAndRedirect = async () => {
      if (!shortCode) {
        setError('Invalid link');
        setLoading(false);
        return;
      }

      try {
        // Resolve short code via SECURITY DEFINER RPC (never exposes the full table)
        const { data, error: fetchError } = await supabase
          .rpc('resolve_pdf_link', { _short_code: shortCode });

        const pdfLink = Array.isArray(data) ? data[0] : data;
        if (fetchError || !pdfLink?.signed_url) {
          setError('Link not found or expired');
          setLoading(false);
          return;
        }

        window.location.href = pdfLink.signed_url as string;
      } catch {
        setError('Failed to load PDF');
        setLoading(false);
      }
    };

    fetchAndRedirect();
  }, [shortCode]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading PDF...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground mb-2">PDF Not Available</h1>
          <p className="text-muted-foreground">{error}</p>
        </div>
      </div>
    );
  }

  return null;
};

export default PdfRedirect;

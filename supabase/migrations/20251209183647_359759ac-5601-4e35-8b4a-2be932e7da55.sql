-- Create game-pdfs bucket for storing generated PDF files
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('game-pdfs', 'game-pdfs', false, 5242880);

-- Allow authenticated users to read PDFs from the bucket
CREATE POLICY "Authenticated users can read game PDFs"
ON storage.objects FOR SELECT
USING (bucket_id = 'game-pdfs' AND auth.role() = 'authenticated');

-- Allow service role to insert PDFs (edge function uses service role)
CREATE POLICY "Service role can insert game PDFs"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'game-pdfs');
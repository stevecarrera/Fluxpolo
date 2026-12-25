import DOMPurify from 'dompurify';
import { SANITIZE_CONFIG } from './sanitizeConfig';

export const sanitizeHtml = (html: string): string => DOMPurify.sanitize(html, SANITIZE_CONFIG);

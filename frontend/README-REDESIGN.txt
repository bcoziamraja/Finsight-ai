FINSIGHT AI FRONTEND REDESIGN

This package contains a redesigned App.tsx and index.css plus your original API-connected page components.
It preserves the existing backend API calls and authentication flow. Dashboard summary figures are read from your documents API and the latest document analysis endpoint; it does not show invented sample financial values.

HOW TO APPLY
1. Stop the Vite development server (Ctrl+C).
2. Open your existing project folder:
   C:\Users\Rajkumar\Desktop\New folder\finsight-ai\frontend\frontend
3. Make a backup copy of your existing src folder.
4. Replace the existing src folder with the src folder from this ZIP.
5. Keep your existing package.json, package-lock.json, vite.config.ts, tsconfig files and index.html unchanged.
6. In the frontend project folder run:
   npm.cmd run dev
7. Open the local Vite URL and test login, Documents upload/delete, AI Assistant, Financial Analysis and PDF download.

NOTES
- Backend remains at http://127.0.0.1:8000, matching your existing API configuration.
- Chat History and Settings are visual placeholders. The backend history endpoints exist, but the current frontend ZIP did not contain a Chat History page implementation. Those pages need a separate functional integration.
- Do not upload .env files, API keys, JWT tokens or passwords.

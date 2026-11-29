This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Languages (English / Spanish)

All text on the operator and technician phone screens lives in `lib/i18n/messages.ts`
(English in `en`, Spanish in `es`). Screens call `const { t } = useLang()` and `t('some.key')`.

- To add or change text: edit **both** `en` and `es`. `npm test` fails if a key is missing in either.
- The language is chosen by `?lang=es` in the link, then the phone's saved choice (the
  English / Español button), then the phone's own language, then English.
- Priority and status names ("Critical", "Waiting", ...) are translated only for display. The
  database keeps the English values.
- API messages stay English on the server. `lib/i18n/server-errors.ts` holds the Spanish version;
  add a line there whenever you add a new `error: "..."` in `lib/tech-*.ts`.
- Not translated on purpose: admin pages, the marketing site, machine names and other text admins
  type in, and the SMS texts (sent from Supabase / Telnyx, outside this repo).

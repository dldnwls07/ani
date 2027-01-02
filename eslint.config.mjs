import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

const eslintConfig = [
  {
    ignores: [
      '.next/**',
      '**/node_modules/**',
      '.worktrees/**',
      'supabase/**',
      'graphify-out/**',
      'mobile/.expo/**',
      'mobile/dist/**',
      'mobile/metro.config.js',
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      'max-lines': ['error', { max: 600, skipBlankLines: false, skipComments: false }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['domain/**/*.ts', 'domain/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/application/*',
                '@/infrastructure/*',
                '@/app/*',
                '@/hooks/*',
                '@supabase/*',
                'next',
                'next/*',
                'react-native',
                'expo*',
                '../../../*',
              ],
              message: 'Domain layer must not depend on outer layers or frameworks.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['application/**/*.ts', 'application/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/infrastructure/*',
                '@/app/*',
                '@/hooks/*',
                '@supabase/*',
                'next',
                'next/*',
                'react-native',
                'expo*',
              ],
              message: 'Application layer must depend only on domain layer.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['hooks/**/*.ts', 'hooks/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/app/*', 'next', 'next/*', 'react-native', 'expo*'],
              message: 'Hooks must stay platform-neutral so mobile screens and unit tests can share them.',
            },
            {
              group: ['@/infrastructure/supabase/*', '@supabase/*'],
              message:
                'Hooks must not access Supabase directly; use application use cases or domain ports.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['mobile/**/*.ts', 'mobile/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/infrastructure/ai/*',
                '@/infrastructure/api/*',
                '@/infrastructure/places/*',
                '@/app/*',
                'next',
                'next/*',
                '@google/genai',
                'react-dom',
                'react-native-web',
              ],
              message: 'The mobile app calls server-only code over HTTP and does not bundle server or web-only modules.',
            },
            {
              group: ['@/infrastructure/supabase/*', '@supabase/*'],
              message:
                'Mobile code must not access Supabase directly; use application use cases or domain ports.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['mobile/src/**/*.tsx'],
    // Touchable is the wrapper itself. The sheet's backdrop is invisible, so it has no press state.
    ignores: ['mobile/src/ui/Touchable.tsx', 'mobile/src/ui/Sheet.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "ImportDeclaration[source.value='react-native'] ImportSpecifier[imported.name=/^(Pressable|Touchable\\w+|Button)$/]",
          message: 'Use ui/Touchable (or a control from ui/primitives) so that a press is visible.',
        },
      ],
    },
  },
  {
    files: ['app/**/*.ts', 'app/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/infrastructure/supabase/*', '@supabase/*'],
              message:
                'API routes must not access Supabase directly; use infrastructure/api helpers or use cases.',
            },
            {
              group: ['react-dom', 'next/navigation', 'next/link', 'next/image', 'framer-motion', 'lucide-react'],
              message: 'app/ is reserved for API route handlers only (mobile-only target).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['mobile/src/**/*.ts', 'mobile/src/**/*.tsx'],
    // Sets the runtime config before anything else loads.
    ignores: ['mobile/src/bootstrap.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/infrastructure/*', '@supabase/*', '@google/genai'],
              message: 'Screens get everything from hooks and never touch the infrastructure layer.',
            },
            {
              group: ['@/app/*', 'next', 'next/*', 'react-dom', 'react-native-web'],
              message: 'The mobile app calls server-only code over HTTP and does not bundle server or web-only modules.',
            },
          ],
        },
      ],
    },
  },
]

export default eslintConfig

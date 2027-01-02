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
                '@/components/*',
                '@/hooks/*',
                '@supabase/*',
                'next/*',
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
                '@/components/*',
                '@/hooks/*',
                '@supabase/*',
                'next/*',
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
    // Web only: redirects with the Next.js router. The mobile app guards its routes itself.
    ignores: ['hooks/useSessionSync.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/app/*', '@/components/*', 'next', 'next/*', 'react-native', 'expo*'],
              message: 'Hooks are shared by the web and mobile apps and must stay platform-neutral.',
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
                '@/components/*',
                'next',
                'next/*',
                '@google/genai',
              ],
              message: 'The mobile app calls server-only code over HTTP and never bundles it.',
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
    files: ['app/**/*.ts', 'app/**/*.tsx', 'components/**/*.ts', 'components/**/*.tsx'],
    ignores: ['app/api/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/infrastructure/*', '@supabase/*'],
              message: 'Screens get everything from hooks and never touch the infrastructure layer.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['app/api/**/*.ts', 'hooks/useSessionSync.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/infrastructure/supabase/*', '@supabase/*'],
              message:
                'Routes and web hooks must not access Supabase directly; use application use cases or domain ports.',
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
              group: ['@/app/*', '@/components/*', 'next', 'next/*'],
              message: 'The mobile app has its own screens.',
            },
          ],
        },
      ],
    },
  },
]

export default eslintConfig

import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

const eslintConfig = [
  {
    ignores: ['.next/**', 'node_modules/**', '.worktrees/**', 'supabase/**', 'graphify-out/**'],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      'max-lines': ['error', { max: 600, skipBlankLines: false, skipComments: false }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['domain/**/*.ts', 'domain/**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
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
      '@typescript-eslint/no-explicit-any': 'error',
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
    files: [
      'application/chat/usecases/ChatUseCase.ts',
      'application/schedule/usecases/DatePlannerUseCase.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/app/*', '@/components/*', '@/hooks/*', '@supabase/*', 'next/*'],
              message: 'Application layer must not depend on UI or framework layers.',
            },
          ],
        },
      ],
    },
  },
]

export default eslintConfig

const path = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')

const repoRoot = path.resolve(__dirname, '..')
const SHARED_FOLDERS = ['domain', 'application', 'hooks', 'infrastructure', 'assets']
const sharedRoots = SHARED_FOLDERS.map((folder) => path.join(repoRoot, folder))

const config = getDefaultConfig(__dirname)

config.watchFolders = [...(config.watchFolders ?? []), ...sharedRoots]

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // The shared alias. tsconfig `paths` also redirects packages for type checking only,
  // so the alias is resolved here instead of through Expo's tsconfigPaths.
  if (moduleName.startsWith('@/')) {
    return context.resolveRequest(context, path.join(repoRoot, moduleName.slice(2)), platform)
  }

  // Shared files sit next to the root API server's node_modules (React 18). Resolve their packages
  // from this app instead, or two copies of React end up in one bundle.
  const isShared = sharedRoots.some((root) => context.originModulePath.startsWith(root + path.sep))
  if (isShared && !moduleName.startsWith('.')) {
    return context.resolveRequest(
      { ...context, originModulePath: path.join(__dirname, 'index.ts') },
      moduleName,
      platform
    )
  }

  return context.resolveRequest(context, moduleName, platform)
}

module.exports = config

@Library('jenkinsSharedLibrary')_
properties([
    parameters([
        booleanParam(name: 'skipFortify', description: 'Skip fortify', defaultValue: 'false')
    ])
])

library identifier: 'snapshot-versioning@feature/development', retriever: modernSCM(
  [$class: 'GitSCMSource',
   remote: 'https://github.com/Equifax/99999_LATAM_snapshot-versioning-library_IIT',
   credentialsId: 'github-equifax-prod'])

def NEXT_TAG = npmVersioningRC()
if (!(NEXT_TAG ==~ /[0-9]+\.[0-9]+\.[0-9]+-SNAPSHOT-RC[0-9]+/)) {
    error("Invalid application version '${NEXT_TAG}'. Expected x.y.z-SNAPSHOT-RCn.")
}

mainPipeline(
    email: 'decisioning_tribe_aconcagua@equifax.com',
    customAppVersion: NEXT_TAG,
    enableNexusIQ: env.BRANCH_NAME.equals("feature/development"),
    enableFortify: env.skipFortify.equals("false") ? !env.BRANCH_NAME.startsWith("dependabot") && !env.BRANCH_NAME.startsWith("PR") : false,
    createImage: env.BRANCH_NAME.equals("feature/development"),
    runJobs: env.BRANCH_NAME.equals("feature/development")
)

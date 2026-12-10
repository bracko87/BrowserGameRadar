// Functions are bundled before onPostBuild. A failed backend deploy prevents publication.
module.exports={
 async onPostBuild({utils}){
  try{const release=await import("../../../scripts/netlify-release-build.mjs");await release.deployBackend();}
  catch(error){utils.build.failBuild("Coordinated production release stopped: "+error.message,{error});}
 },
 async onSuccess({utils}){
  try{
   const {releaseContext}=await import("../../../scripts/netlify-release-build.mjs");
   const sha=releaseContext(process.env);if(!sha)return;
   const {verifyLive}=await import("../../../scripts/release-production.mjs");
   await verifyLive(sha);
   console.log("RELEASE SUCCESS: live frontend and backend verified for "+sha);
  }catch(error){
   // The provider may already have published; do not claim rollback.
   utils.build.failPlugin("Published deploy could not be verified end to end. Check both versions before retrying.",{error});
  }
 }
};

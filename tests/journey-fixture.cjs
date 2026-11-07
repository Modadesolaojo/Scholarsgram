// Explicit test data only; never loaded by the deployed frontend.
function journeyFixture(count) {
  const paths = [['planning'], ['submitted','interview','offer'], ['offer'], ['planning','withdrawn'], ['submitted','rejected'], ['awaiting'], ['submitted','waitlisted'], ['submitted','interview','preparing']];
  return Array.from({length:count},(_,i)=>{
    const path=paths[i%paths.length];
    return {id:'fixture-'+i,title:'Private programme '+i,org:'Private organisation',notes:'Private notes',category:['admission','scholarship','grant','job','general'][i%5],status:path.at(-1),cycleYear:i%2?2025:2026,attempt:1,priority:2,deadline:null,createdAt:1,updatedAt:100,pipeline:[],linkedId:null,statusHistory:path.map((status,j)=>({status,at:j+1,...(i%8===2?{inferred:true}:{})}))};
  });
}
module.exports={journeyFixture};

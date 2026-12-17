import { runMath } from './math.js';
import { runData } from './data.js';
import { runAnalytics, runDateTime, runUnitConversion, runFinance, runGeo, runGraph } from './analytics.js';

export const TOOL_CATALOG = [
  { id:'precision-calculator', number:76, name:'Precision Calculator', category:'math', actions:['calculate'], description:'Evaluates expressions with a safe parser and IEEE-754 binary64 arithmetic, normalised to up to 15 significant digits; no eval or dynamic code execution.' },
  { id:'symbolic-mathematics', number:77, name:'Symbolic Mathematics Engine', category:'math', actions:['simplify','differentiate','evaluate'], description:'Simplifies expressions and symbolically differentiates supported expressions.' },
  { id:'equation-solver', number:78, name:'Equation Solver', category:'math', actions:['solve'], description:'Solves linear and quadratic polynomial equations, including complex roots.' },
  { id:'matrix-engine', number:79, name:'Matrix Engine', category:'math', actions:['transpose','determinant','inverse','multiply','add','subtract','solve'], description:'Performs matrix arithmetic, inversion, determinants and linear-system solving.' },
  { id:'numerical-computation', number:80, name:'Numerical Computation Engine', category:'math', actions:['evaluate','derivative','integrate','root'], description:'Evaluates functions and applies central differences, Simpson integration and bisection.' },
  { id:'statistics-engine', number:81, name:'Statistics Engine', category:'analytics', actions:['describe','percentile','frequency','covariance','correlation','regression'], description:'Computes descriptive statistics, quantiles, covariance, correlation and linear regression.' },
  { id:'spreadsheet-calculation', number:82, name:'Spreadsheet Calculation Engine', category:'data', actions:['calculate'], description:'Evaluates spreadsheet cells and formulas with cell references, vertical ranges and common aggregates.' },
  { id:'sql-query-engine', number:83, name:'SQL Query Engine', category:'data', actions:['select'], description:'Runs read-only SELECT queries over provided JSON rows with filtering, grouping, ordering and limits.' },
  { id:'dataframe-engine', number:84, name:'DataFrame Engine', category:'data', actions:['head','select','filter','sort','groupBy','join'], description:'Transforms and joins structured rows and columns in memory.' },
  { id:'data-cleaning-engine', number:85, name:'Data Cleaning Engine', category:'data', actions:['clean'], description:'Trims values, normalises empty cells, fills missing values, coerces numbers and removes duplicates.' },
  { id:'data-validation-engine', number:86, name:'Data Validation Engine', category:'data', actions:['validate'], description:'Validates rows against required, type, range, enum and pattern rules.' },
  { id:'data-sorting-engine', number:87, name:'Data Sorting Engine', category:'data', actions:['sort'], description:'Performs stable multi-column sorting with mixed numeric and text values.' },
  { id:'data-aggregation-engine', number:88, name:'Data Aggregation Engine', category:'data', actions:['aggregate'], description:'Groups records and computes count, sum, mean, min, max, first and last.' },
  { id:'etl-engine', number:89, name:'ETL Engine', category:'data', actions:['run'], description:'Executes an ordered sequence of supported data transforms with per-step output information.' },
  { id:'data-format-converter', number:90, name:'Data Format Converter', category:'data', actions:['convert'], description:'Converts JSON, CSV and XML with bounded parsing and safe XML handling.' },
  { id:'simulation-engine', number:91, name:'Simulation Engine', category:'analytics', actions:['monteCarlo','estimatePi','euler','dice'], description:'Runs seeded Monte Carlo estimates, numerical ODE simulation and dice experiments.' },
  { id:'statistical-sampling', number:92, name:'Statistical Sampling Engine', category:'analytics', actions:['simple','systematic','stratified'], description:'Samples finite populations with reproducible optional seeds.' },
  { id:'date-time-engine', number:93, name:'Date and Time Engine', category:'utilities', actions:['parse','format','timezone','add','diff'], description:'Parses, formats, offsets and compares timestamps and IANA time zones.' },
  { id:'unit-conversion-engine', number:94, name:'Unit Conversion Engine', category:'utilities', actions:['convert'], description:'Converts common length, mass, volume, area, speed, time, pressure, energy, data and temperature units.' },
  { id:'financial-computation', number:95, name:'Financial Computation Engine', category:'finance', actions:['simpleInterest','compoundInterest','loanPayment','amortization','cagr','npv','irr','ratio'], description:'Computes interest, loans, amortisation, CAGR, NPV, IRR and basic financial ratios.' },
  { id:'geospatial-computation', number:96, name:'Geospatial Computation Engine', category:'geo', actions:['distance','bearing','destination','polygonArea'], description:'Calculates geodesic distances, bearings, destinations and spherical polygon areas.' },
  { id:'graph-computation', number:97, name:'Graph Computation Engine', category:'graphs', actions:['bfs','dfs','shortestPath','connectedComponents','topologicalSort'], description:'Traverses graphs and computes shortest paths, components and topological order.' },
  { id:'data-profiling-engine', number:98, name:'Data Profiling Engine', category:'data', actions:['profile'], description:'Profiles data completeness, unique values, inferred types, numeric distributions, string lengths, duplicates and IQR outliers without returning raw example values by default.' }
 ];

// Machine-readable schemas make the catalogue discoverable by agents without provider-specific SDKs.
const objectSchema = (properties, required=[]) => ({ type:'object', properties, required, additionalProperties:true });
const arr = (items={}) => ({ type:'array', items });
const num = { type:'number' }, str = { type:'string' };
const INPUT_SCHEMAS = {
 'precision-calculator': objectSchema({expression:{type:'string'},variables:{type:'object',additionalProperties:{type:'number'}},significantDigits:{type:'integer',minimum:1,maximum:15}},['expression']),
 'symbolic-mathematics': objectSchema({action:{enum:['simplify','differentiate','evaluate']},expression:str,variable:str,variables:{type:'object'}},['expression']),
 'equation-solver': objectSchema({equation:str,expression:str,variable:str},['equation']),
 'matrix-engine': objectSchema({action:{enum:['transpose','determinant','inverse','multiply','add','subtract','solve']},matrix:arr(arr(num)),other:arr(arr(num)),vector:arr(num)},['matrix']),
 'numerical-computation': objectSchema({action:{enum:['evaluate','derivative','integrate','root']},expression:str,variable:str,x:num,a:num,b:num,steps:{type:'integer',minimum:2,maximum:100000},tolerance:num},['expression']),
 'statistics-engine': objectSchema({action:{enum:['describe','percentile','frequency','covariance','correlation','regression']},values:arr(num),x:arr(num),y:arr(num),p:{type:'number',minimum:0,maximum:100}}),
 'spreadsheet-calculation': objectSchema({cells:{type:'object'},cell:str},['cells']),
 'sql-query-engine': objectSchema({query:str,data:arr({type:'object'}),tables:{type:'object'}} ,['query']),
 'dataframe-engine': objectSchema({action:{enum:['head','select','filter','sort','groupBy','join']},data:arr({type:'object'}),columns:arr(str),where:str,by:arr(),groupBy:arr(str),aggregations:{type:'object'},right:arr({type:'object'}),leftKey:str,rightKey:str}),
 'data-cleaning-engine': objectSchema({data:arr({type:'object'}),options:{type:'object',properties:{trimStrings:{type:'boolean'},emptyToNull:{type:'boolean'},fillMissing:{type:'object'},coerceNumber:arr(str),lowercaseFields:arr(str),dedupeBy:arr(str)}}},['data']),
 'data-validation-engine': objectSchema({data:arr({type:'object'}),schema:{type:'object'}},['data','schema']),
 'data-sorting-engine': objectSchema({data:arr({type:'object'}),by:arr(),keys:arr()},['data']),
 'data-aggregation-engine': objectSchema({data:arr({type:'object'}),groupBy:arr(str),aggregations:{type:'object'}},['data']),
 'etl-engine': objectSchema({data:{},steps:arr({type:'object',required:['tool']})},['steps']),
 'data-format-converter': objectSchema({from:{enum:['json','csv','xml']},to:{enum:['json','csv','xml']},data:{},rootName:str},['from','to','data']),
 'simulation-engine': objectSchema({action:{enum:['monteCarlo','estimatePi','euler','dice']},expression:str,derivative:str,min:num,max:num,samples:{type:'integer',minimum:100,maximum:1000000},seed:{type:'integer'},t0:num,tEnd:num,y0:num,steps:{type:'integer'}}),
 'statistical-sampling': objectSchema({action:{enum:['simple','systematic','stratified']},population:arr(),size:{type:'integer',minimum:1},seed:{type:'integer'},strata:str},['population']),
 'date-time-engine': objectSchema({action:{enum:['parse','format','timezone','add','diff']},date:str,start:str,end:str,amount:num,unit:str,timeZone:str}),
 'unit-conversion-engine': objectSchema({value:num,from:str,to:str},['value','from','to']),
 'financial-computation': objectSchema({action:{enum:['simpleInterest','compoundInterest','loanPayment','amortization','cagr','npv','irr','ratio']},principal:num,annualRate:num,years:num,months:{type:'integer'},cashFlows:arr(num),discountRate:num}),
 'geospatial-computation': objectSchema({action:{enum:['distance','bearing','destination','polygonArea']},from:objectSchema({lat:num,lon:num},['lat','lon']),to:objectSchema({lat:num,lon:num},['lat','lon']),points:arr({type:'object',properties:{lat:num,lon:num}}),bearingDegrees:num,distanceKm:num}),
 'graph-computation': objectSchema({action:{enum:['bfs','dfs','shortestPath','connectedComponents','topologicalSort']},nodes:arr(),edges:arr(),start:{type:['string','number']},target:{type:['string','number']},directed:{type:'boolean'}}),
 'data-profiling-engine': objectSchema({data:arr({type:'object'}),includeTopValues:{type:'boolean'},topValueLimit:{type:'integer',minimum:1,maximum:20}},['data'])
};
for (const item of TOOL_CATALOG) item.inputSchema = INPUT_SCHEMAS[item.id];

const TOOL_MAP = new Map(TOOL_CATALOG.map(x=>[x.id,x]));
export function runTool(input={}) {
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Request body must be a JSON object.');
  const tool=String(input.tool||input.engine||'').trim();
  if(!TOOL_MAP.has(tool))throw new Error(`Unknown tool: ${tool}. Call GET /api/v1/catalog for supported tools.`);
  const payload={...input};delete payload.tool;delete payload.engine;
  const result = tool==='precision-calculator'||tool==='symbolic-mathematics'||tool==='equation-solver'||tool==='matrix-engine'||tool==='numerical-computation'
    ? runMath(tool,payload)
    : ['statistics-engine','statistical-sampling','simulation-engine'].includes(tool)
      ? runAnalytics(tool,payload)
      : tool==='date-time-engine' ? runDateTime(payload)
        : tool==='unit-conversion-engine' ? runUnitConversion(payload)
          : tool==='financial-computation' ? runFinance(payload)
            : tool==='geospatial-computation' ? runGeo(payload)
              : tool==='graph-computation' ? runGraph(payload)
                : runData(tool,payload);
  return {ok:true,tool,toolNumber:TOOL_MAP.get(tool).number,result};
}

export function validateInputSize(input) {
  const text=JSON.stringify(input);
  if(text.length>1_000_000)throw new Error('Request body exceeds the 1 MB API limit.');
  const walk=(v,d=0)=>{if(d>20)throw new Error('Input nesting exceeds 20 levels.');if(Array.isArray(v)){if(v.length>100000)throw new Error('An array exceeds the 100,000 item limit.');for(const x of v)walk(x,d+1);}else if(v&&typeof v==='object'){for(const x of Object.values(v))walk(x,d+1);}};
  walk(input);
}

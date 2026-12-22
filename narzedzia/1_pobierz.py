# Pobiera wycinek Overture Maps (dane OpenStreetMap) dla okolic Grodziska. Wymaga: pip install pyarrow
import os,time,sys,concurrent.futures as cf,pyarrow as pa,pyarrow.parquet as pq,pyarrow.fs as fs,pyarrow.compute as pc
s=fs.S3FileSystem(anonymous=True,region='us-west-2')
X0,X1,Y0,Y1=22.66,22.83,52.53,52.63
def one(p):
    for a in range(3):
        try:
            f=pq.ParquetFile(s.open_input_file(p)); m=f.metadata; out=[]
            idx={m.row_group(0).column(i).path_in_schema:i for i in range(m.num_columns)}
            for g in range(m.num_row_groups):
                r=m.row_group(g); st=lambda k:r.column(idx['bbox.'+k]).statistics
                if st('xmin').min<X1 and st('xmax').max>X0 and st('ymin').min<Y1 and st('ymax').max>Y0:
                    t=f.read_row_group(g); b=t['bbox'].combine_chunks()
                    q=lambda k:pc.struct_field(b,k)
                    out.append(t.filter(pc.and_(pc.and_(pc.less(q('xmin'),X1),pc.greater(q('xmax'),X0)),pc.and_(pc.less(q('ymin'),Y1),pc.greater(q('ymax'),Y0)))))
            return out
        except Exception as e: err=e
    print('ERR',p,err); return []
for n,t in [('divisions','division'),('transportation','segment'),('buildings','building'),('base','land_use'),('base','land'),('base','water'),('base','infrastructure'),('places','place'),('addresses','address')]:
    T=time.time()
    fl=[i.path for i in s.get_file_info(fs.FileSelector(f'overturemaps-us-west-2/release/2026-12-16.0/theme={n}/type={t}'))]
    with cf.ThreadPoolExecutor(16) as ex: r=[x for o in ex.map(one,fl) for x in o]
    r=[x for x in r if len(x)]
    if r: tb=pa.concat_tables(r); pq.write_table(tb,t+'.parquet')
    print(t,len(fl),sum(map(len,r)),round(time.time()-T),flush=True)

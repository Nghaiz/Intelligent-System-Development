import sys,nbformat
from nbclient import NotebookClient
p=sys.argv[1]; nb=nbformat.read(p,4)
NotebookClient(nb,timeout=900,kernel_name="python3",resources={"metadata":{"path":"notebooks"}}).execute()
nbformat.write(nb,p); print("xong",p,sum(o.output_type=="error" for c in nb.cells if c.cell_type=="code" for o in c.outputs))

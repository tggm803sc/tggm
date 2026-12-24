import copy
import json
import pathlib
import struct
import tempfile
import unittest
from phase72_assets import parse_glb, make_glb, image_payloads, material_sidecar, guarded_path, house_wall_bounds, sha

PNG=b"\x89PNG\r\n\x1a\nfixture"
DOC={"asset":{"version":"2.0"},"buffers":[{"byteLength":len(PNG)}],
     "images":[{"mimeType":"image/png","bufferView":0}],
     "bufferViews":[{"buffer":0,"byteOffset":0,"byteLength":len(PNG)}],
     "textures":[{"source":0}],"materials":[{"pbrMetallicRoughness":{"baseColorTexture":{"index":0}},"occlusionTexture":{"index":0,"texCoord":1}}],
     "meshes":[{"primitives":[{"material":0,"attributes":{"POSITION":0,"TEXCOORD_0":1,"TEXCOORD_1":2}}]}]}
class Phase72Tests(unittest.TestCase):
 def test_glb_roundtrip_and_exact_embedded_image(self):
  j,b=parse_glb(make_glb(DOC,PNG))
  items=list(image_payloads(j,b))
  self.assertEqual(items[0][1],PNG)
  self.assertEqual(items[0][0]["sha256"],sha(PNG))
 def test_source_uv_channels_retained(self):
  m=material_sidecar(DOC,[p for p,_ in image_payloads(DOC,PNG)])
  self.assertEqual([x["texCoord"] for x in m["materials"][0]["bindings"]],[0,1])
  self.assertEqual(m["missing_required_uv"],[])
 def test_required_uv_detected(self):
  d=copy.deepcopy(DOC);del d["meshes"][0]["primitives"][0]["attributes"]["TEXCOORD_1"]
  self.assertEqual(len(material_sidecar(d,[p for p,_ in image_payloads(d,PNG)])["missing_required_uv"]),1)
 def test_external_uri_rejected(self):
  d=copy.deepcopy(DOC);d["images"][0]["uri"]="external.png"
  with self.assertRaisesRegex(ValueError,"External"):
   parse_glb(make_glb(d,PNG))
 def test_invalid_image_range_rejected(self):
  d=copy.deepcopy(DOC);d["bufferViews"][0]["byteLength"]=900
  with self.assertRaisesRegex(ValueError,"bufferView"):
   list(image_payloads(d,PNG))
 def test_footprint_preserves_wall_opening(self):
  layout={"colliders":[{"id":1,"tag":"wall","minX":-3,"maxX":-1,"minZ":3,"maxZ":3.3},
      {"id":2,"tag":"wall","minX":1,"maxX":3,"minZ":3,"maxZ":3.3},
      {"id":3,"tag":"door","minX":-1,"maxX":1,"minZ":3,"maxZ":3.3}]}
  a,b=house_wall_bounds(layout)
  self.assertEqual(a["max"][0],-1);self.assertEqual(b["min"][0],1)
  self.assertEqual(a["min"][1],-3.3);self.assertEqual(a["max"][1],-3)
 def test_reparse_and_traversal_rejected(self):
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d);(p/"link").symlink_to(p,target_is_directory=True)
   with self.assertRaisesRegex(ValueError,"Redirected"): guarded_path(p/"link"/"x")
   with self.assertRaisesRegex(ValueError,"Traversal"): guarded_path(p/".."/"x")
if __name__=="__main__": unittest.main()

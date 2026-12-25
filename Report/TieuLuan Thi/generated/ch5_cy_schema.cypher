CREATE CONSTRAINT entity_id IF NOT EXISTS FOR (e:Entity) REQUIRE e.id IS UNIQUE;
CREATE CONSTRAINT chunk_id IF NOT EXISTS FOR (c:Chunk) REQUIRE c.id IS UNIQUE;
CREATE CONSTRAINT company_ticker IF NOT EXISTS FOR (c:Company) REQUIRE c.ticker IS UNIQUE;
CREATE FULLTEXT INDEX entity_names IF NOT EXISTS FOR (e:Entity) ON EACH [e.name, e.ticker];
CREATE VECTOR INDEX vec_hetionet IF NOT EXISTS
FOR (c:ChunkHetionet) ON (c.embedding)
OPTIONS {indexConfig: {`vector.dimensions`: 768,
                        `vector.similarity_function`: 'cosine'}};

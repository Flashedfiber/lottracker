--
-- PostgreSQL database dump
--

\restrict J2mV5xra480gXrcZHmVIAvruGkOkUbR9X6FphYTcBpXz9rZoPjaI7kXJ9tPbLwA

-- Dumped from database version 16.15
-- Dumped by pg_dump version 16.15

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: outbound_entries; Type: TABLE; Schema: public; Owner: lottracker
--

CREATE TABLE public.outbound_entries (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    parcel_id text NOT NULL,
    quantity_sold numeric(10,2) NOT NULL,
    sold_date timestamp with time zone DEFAULT now() NOT NULL,
    buyer_ref text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    voided_at timestamp with time zone,
    CONSTRAINT outbound_entries_quantity_sold_check CHECK ((quantity_sold > (0)::numeric))
);


ALTER TABLE public.outbound_entries OWNER TO lottracker;

--
-- Name: parcels; Type: TABLE; Schema: public; Owner: lottracker
--

CREATE TABLE public.parcels (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    gr_number text NOT NULL,
    item_description text NOT NULL,
    received_date timestamp with time zone DEFAULT now() NOT NULL,
    quantity_in integer NOT NULL,
    quantity_sold integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    unit_quantity numeric(10,2),
    quantity_unit text,
    primary_unit text,
    party_name text,
    bill_number text,
    CONSTRAINT parcels_primary_unit_check CHECK ((primary_unit = ANY (ARRAY['meters'::text, 'pieces'::text]))),
    CONSTRAINT parcels_quantity_in_check CHECK ((quantity_in > 0)),
    CONSTRAINT quantity_sold_within_bounds CHECK (((quantity_sold >= 0) AND (quantity_sold <= quantity_in)))
);


ALTER TABLE public.parcels OWNER TO lottracker;

--
-- Name: stock_summary; Type: VIEW; Schema: public; Owner: lottracker
--

CREATE VIEW public.stock_summary AS
 SELECT gr_number,
    item_description,
    received_date,
    quantity_in,
    primary_unit,
    quantity_sold,
    (quantity_in - quantity_sold) AS quantity_remaining,
    unit_quantity,
    quantity_unit,
    party_name,
    bill_number,
        CASE
            WHEN ((quantity_in - quantity_sold) > 0) THEN true
            ELSE false
        END AS is_active
   FROM public.parcels
  ORDER BY received_date DESC;


ALTER VIEW public.stock_summary OWNER TO lottracker;

--
-- Data for Name: outbound_entries; Type: TABLE DATA; Schema: public; Owner: lottracker
--

COPY public.outbound_entries (id, parcel_id, quantity_sold, sold_date, buyer_ref, created_at, voided_at) FROM stdin;
5054d570-c15e-4c31-986f-65f2c298258c	58ffe687-00e9-49ce-92d9-c94ace3cbab9	753.00	2026-08-26 09:35:31.684+00	shanti saree 210	2026-08-26 09:35:31.684+00	\N
ea034ba4-cfde-4dea-b3f0-7b7a40b1f6ec	1a12002b-0865-453e-a994-404ada6156e9	816.00	2026-08-26 09:54:08.177+00	sv creations 220	2026-08-26 09:54:08.177+00	\N
31958569-6af6-48bc-8ca0-5dad816e6409	58ffe687-00e9-49ce-92d9-c94ace3cbab9	500.00	2026-08-26 12:10:26.001+00	sv creations 229	2026-08-26 12:10:26.001+00	2026-08-26 12:10:57.46+00
16a1f3e4-15c8-467d-8a1f-c4ebd4ffd8c5	63aac2a0-a121-45ca-a3c8-4c37096c2e64	809.00	2026-08-27 08:32:27.016+00	\N	2026-08-27 08:32:27.016+00	\N
2ed28f28-3da0-43a2-8cd1-4ca41b2b55dd	63aac2a0-a121-45ca-a3c8-4c37096c2e64	407.00	2026-08-27 08:33:03.724+00	ruby fashion 201	2026-08-27 08:33:03.724+00	\N
af1595b2-703b-4ea9-a377-5ad809cc4781	8c6b6208-537e-4258-a019-6ec613018ddd	850.00	2026-08-27 11:56:37.073+00	neelima sales 219	2026-08-27 11:56:37.073+00	\N
182a5835-2893-4ca2-b565-ec78dc89bd7e	d7fb4605-4b68-48d9-b58f-aa38be43a5cb	529.00	2026-08-28 10:47:17.529+00	apsara india 226	2026-08-28 10:47:17.529+00	\N
3eff691a-7c16-4736-84b0-21998b326924	1eb88349-699b-4be0-8cbc-234b84058624	2180.00	2026-08-28 10:56:24.771+00	new aishwarya 164 & 192	2026-08-28 10:56:24.771+00	\N
15c4933f-abe3-44ea-be94-ebcb1da00c8b	104ebf01-db8e-4cac-ac64-9c402985cb80	902.00	2026-08-28 11:13:20.249+00	rubi fashion 202	2026-08-28 11:13:20.249+00	\N
2dfe47b2-7c90-44ef-bcda-a911e215d3b3	104ebf01-db8e-4cac-ac64-9c402985cb80	824.75	2026-08-28 11:13:41.456+00	apsar india 199	2026-08-28 11:13:41.456+00	\N
dfeb7b70-edfc-4d95-b813-7e25db5c5b6f	104ebf01-db8e-4cac-ac64-9c402985cb80	688.25	2026-08-28 11:14:08.734+00	rubi fashion 211	2026-08-28 11:14:08.734+00	\N
939438e8-d2a8-4667-9aab-c1d5781def20	104ebf01-db8e-4cac-ac64-9c402985cb80	769.00	2026-08-28 11:14:35.748+00	\N	2026-08-28 11:14:35.748+00	2026-08-28 11:15:45.782+00
2ae45c16-5056-4175-b8b5-3ffecbcca058	104ebf01-db8e-4cac-ac64-9c402985cb80	769.00	2026-08-28 11:16:09.351+00	apsara india 226	2026-08-28 11:16:09.351+00	\N
2521cf65-fdfb-4b6e-a478-f1b583070c56	104ebf01-db8e-4cac-ac64-9c402985cb80	99.00	2026-08-28 11:16:25.062+00	money creations 212	2026-08-28 11:16:25.062+00	\N
27202387-49dc-4a6b-aaba-61b18f3c3d3c	de4cfa0c-25cd-416c-ac8f-5fa465f30325	390.75	2026-08-28 11:32:04.297+00	mjj zari 167	2026-08-28 11:32:04.297+00	\N
9a418dee-ab28-4f19-9e95-37ac6f209332	f463ddda-41ca-4ea4-b16c-f1fc2ce635ff	521.00	2026-08-28 13:19:49.848+00	new aishwarya 113	2026-08-28 13:19:49.848+00	\N
655a5bc4-a86e-4eb0-97ab-72ba6cce5a4b	e79a9044-c472-4c6b-854e-1579a36bd12f	692.00	2026-08-28 13:20:20.06+00	new aishwarya 113	2026-08-28 13:20:20.06+00	\N
cecc5193-ddf5-49d9-9834-50797e80e765	37c1e75c-962d-4460-af32-c38598176246	627.00	2026-08-28 13:20:57.947+00	new aishwarya 141	2026-08-28 13:20:57.947+00	\N
2d746c15-133c-4b9a-85ce-7fae671ad8eb	b93a4925-416d-4762-8a3c-46aaae0a1f78	440.75	2026-08-28 13:21:59.666+00	quba 181	2026-08-28 13:21:59.666+00	\N
f4b1ff21-90f8-490d-ac7d-47823b415a0a	e4a7c1a9-9c35-40d1-a767-07aef4f211f5	762.00	2026-08-28 13:25:01.152+00	gp textiles 151	2026-08-28 13:25:01.152+00	\N
4888b75d-32f8-44a5-bef6-4a32608dc6c8	f52d695e-788f-4d1e-ae46-36c582135aac	838.00	2026-08-28 13:25:23.279+00	neelima sales 146	2026-08-28 13:25:23.279+00	\N
4f32eebd-5293-4532-a096-338be9f49367	3e4025ee-d6bd-4a0b-814f-db0fa0879d12	100.00	2026-08-28 13:25:43.97+00	dogra 178	2026-08-28 13:25:43.97+00	\N
a0e28be3-c1f5-41bf-bbc4-ffbffcf430d1	4b52bd38-c06c-4cdb-8bfe-ca66fe2d9a27	818.00	2026-08-28 13:35:33.827+00	shanti saree 91	2026-08-28 13:35:33.827+00	\N
d47b48e6-49ef-46ae-84ac-061578669392	567ceba5-b638-4a4e-8ddc-f17c8421edb3	760.00	2026-08-28 13:36:02.85+00	mahi 184	2026-08-28 13:36:02.85+00	\N
cba3af23-a284-42b1-a59e-dc341a60aa9e	a8d8a53f-26fc-4e2b-a09c-c31513f07752	850.00	2026-08-28 13:36:20.301+00	hk 154	2026-08-28 13:36:20.301+00	\N
480fb538-3dfa-4533-918e-7dba0c32729a	ae3bc9b5-9023-4e62-b673-149d0af5e50a	879.00	2026-08-28 13:36:45.083+00	vandana sarees 171	2026-08-28 13:36:45.083+00	\N
d9686963-c9a3-4687-812e-3f5611ce7109	9a082c90-c3f0-44f0-9295-6658d46be864	700.00	2026-08-28 13:44:11.576+00	apsara saree 116	2026-08-28 13:44:11.576+00	\N
ae10f361-a5d8-4660-86ed-fa4a22238e5a	e73fb51f-2ae0-4334-b2a7-697ed7df2380	251.75	2026-08-28 13:44:50.632+00	saman creation 179	2026-08-28 13:44:50.632+00	\N
168b22b9-b1fb-4eeb-b136-fa08958a3b64	e7501cdd-558d-478e-8677-709c12c9f70a	690.00	2026-08-28 13:45:26.859+00	apsara india 117	2026-08-28 13:45:26.859+00	\N
ee32966f-0213-4040-8f18-075927ce274a	68a76315-3da9-4496-b089-823774d5b0be	723.00	2026-08-28 13:45:54.035+00	apsara india 117	2026-08-28 13:45:54.035+00	\N
93c9307e-6de4-4840-b7a4-44bf7c9dd8c2	4473d8bb-8e48-4d16-82fc-ee131d28c330	664.00	2026-08-28 13:47:20.381+00	apsara india 116	2026-08-28 13:47:20.381+00	\N
3d1098d7-74bf-46a0-af46-23debf030c74	b3054c9c-de1a-41bc-aca2-73d3fe239e31	686.00	2026-08-28 13:48:14.622+00	zari kala 132	2026-08-28 13:48:14.622+00	\N
81db0f58-4cab-414f-a2f0-4cabf0b9e462	4e53ecc1-5ada-4622-af5a-cb7991fbfe54	703.00	2026-08-28 13:48:39.233+00	apsara india 116	2026-08-28 13:48:39.233+00	\N
e69cbe0d-85fc-45fa-a39f-f8e1f0822b4d	58ffe687-00e9-49ce-92d9-c94ace3cbab9	498.50	2026-08-28 15:04:14.015+00	sahil silk store 228	2026-08-28 15:04:14.015+00	\N
3c4a1f5e-00a0-4b23-a3ad-2c6f2f95c1c8	320539e8-6424-43fa-a4ad-fc85d619a962	448.00	2026-09-01 11:41:27.617+00	sangam art 232	2026-09-01 11:41:27.617+00	\N
2b232deb-5c0b-4409-81c5-b723da4e1e0a	58ffe687-00e9-49ce-92d9-c94ace3cbab9	805.00	2026-09-01 12:05:08.866+00	durga saree 231	2026-09-01 12:05:08.866+00	\N
52fdef9f-9793-4014-8805-9cb708eb31ec	ac8f63c4-dd3b-4d20-b775-ebd514cc2508	697.00	2026-09-02 11:20:54.47+00	kala kriti 236	2026-09-02 11:20:54.47+00	\N
26a0ad58-b374-4df3-8636-c1ebcc00e67d	a79f5946-d096-4268-8044-0f7ef86d8f61	821.25	2026-09-02 13:28:17.209+00	aman creations 239	2026-09-02 13:28:17.209+00	\N
3cf12f4f-9abd-4fc0-bd31-fb99d5893aa1	96fcb26c-4fba-473c-8394-81a52f307a53	879.50	2026-09-02 13:34:22.562+00	ah suit house 77	2026-09-02 13:34:22.562+00	\N
193133db-2719-4523-a876-77c5a008064e	96fcb26c-4fba-473c-8394-81a52f307a53	1595.00	2026-09-02 13:37:14.689+00	nariman sarees 78	2026-09-02 13:37:14.689+00	\N
91787503-e2fe-4074-ae12-e01ee88455c2	4695911a-6319-46b1-a020-5415c289c312	1593.25	2026-09-02 13:44:05.533+00	nariman sarees 80	2026-09-02 13:44:05.533+00	\N
783da727-39bf-4f49-a284-599e8a798005	4695911a-6319-46b1-a020-5415c289c312	787.00	2026-09-02 13:44:25.304+00	\N	2026-09-02 13:44:25.304+00	2026-09-02 13:47:02.294+00
dfb6151e-7d53-4c5b-847d-c96924ee3245	4695911a-6319-46b1-a020-5415c289c312	787.00	2026-09-02 13:47:27.351+00	rizvi 81	2026-09-02 13:47:27.351+00	\N
06af5059-7314-4adf-8d01-da7ecb58d988	cf91b21b-ffb0-4000-b6dd-39134a9593eb	772.75	2026-09-02 13:49:08.466+00	zari kala 85	2026-09-02 13:49:08.466+00	\N
890bcfce-3039-44f6-8f1e-0b556802e7ea	cf91b21b-ffb0-4000-b6dd-39134a9593eb	823.50	2026-09-02 13:53:46.197+00	shanti saree 93	2026-09-02 13:53:46.197+00	\N
78dcc2f4-b507-42c5-81f4-7d1df3fde4c1	cf91b21b-ffb0-4000-b6dd-39134a9593eb	860.25	2026-09-02 14:02:59.946+00	apsara saree 104	2026-09-02 14:02:59.946+00	\N
b633a89a-0d08-4c6b-bc02-5bf6f920a9a2	fc324697-6b66-4fea-9386-0b2c93445d4b	822.00	2026-09-02 14:06:29.051+00	apsara 197	2026-09-02 14:06:29.051+00	\N
0fd5117c-65fe-48c2-acb7-99d7749005e7	d5e9fb79-bee6-4b62-81ee-71708541cde7	814.75	2026-09-02 14:09:29.558+00	fashion app 94	2026-09-02 14:09:29.558+00	\N
7c80105a-ab31-486a-b0a0-59836217e908	d5e9fb79-bee6-4b62-81ee-71708541cde7	867.75	2026-09-02 14:10:03.171+00	apsara india 100	2026-09-02 14:10:03.171+00	\N
33fc55b6-6d43-4632-a2a8-2d8493e41729	d5e9fb79-bee6-4b62-81ee-71708541cde7	841.00	2026-09-02 14:10:38.446+00	gp textiles 102	2026-09-02 14:10:38.446+00	\N
8b57522d-0dec-4c2f-adf8-2c0dc4b516a4	6918dd3e-2484-45af-810c-d9460bbae82d	681.50	2026-09-03 10:17:47.419+00	rs fashions 240	2026-09-03 10:17:47.419+00	\N
e31250f1-5e10-420a-b20d-f83f110ce449	5b4a6662-73fd-4cc6-969b-3517a4e8b7a9	886.75	2026-09-04 11:42:41.11+00	mahi fashion 241	2026-09-04 11:42:41.11+00	\N
80fc0f14-65e5-4e3f-a9b8-2867df5508d4	b8f403cd-f462-42fd-a385-fea3bc672992	419.00	2026-09-04 14:19:19.495+00	sunny tex 247	2026-09-04 14:19:19.495+00	\N
c450c694-839b-42f0-a5a0-a87de5cdfa86	bf50f300-e7b6-4b97-87ae-7af15ac04faa	635.75	2026-09-04 14:21:24.768+00	gp textiles 230	2026-09-04 14:21:24.768+00	\N
db6fee73-cf04-48c4-90d2-e8754bafd807	a6c2ff67-2eb3-456c-bbdf-2088a3b497d5	683.25	2026-09-04 14:22:07.435+00	gp textiles 230	2026-09-04 14:22:07.435+00	\N
d76e88ee-0c86-4389-9de5-971be6e35902	73b9dc0f-6c51-44df-8590-d36b4c3b4f24	744.00	2026-09-07 09:01:17.355+00	durga saree 248	2026-09-07 09:01:17.355+00	\N
8800172a-7b39-4090-a51c-42fd755c7bce	73b9dc0f-6c51-44df-8590-d36b4c3b4f24	770.00	2026-09-07 09:01:43.27+00	aman creations 249	2026-09-07 09:01:43.27+00	\N
\.


--
-- Data for Name: parcels; Type: TABLE DATA; Schema: public; Owner: lottracker
--

COPY public.parcels (id, gr_number, item_description, received_date, quantity_in, quantity_sold, created_at, unit_quantity, quantity_unit, primary_unit, party_name, bill_number) FROM stdin;
104ebf01-db8e-4cac-ac64-9c402985cb80	468754	natural creap	2026-08-15 00:00:00+00	3283	3282	2026-08-27 08:29:30.134+00	36.00	taka_bale	meters	\N	\N
5b4a6662-73fd-4cc6-969b-3517a4e8b7a9	135803	UPADA	2026-08-27 00:00:00+00	887	886	2026-08-28 10:42:35.16+00	\N	\N	meters	RAMA TRADERS	08
d7fb4605-4b68-48d9-b58f-aa38be43a5cb	135184	upada	2026-08-27 00:00:00+00	820	529	2026-08-28 10:40:16.388+00	\N	\N	meters	rama traders	07
1a12002b-0865-453e-a994-404ada6156e9	4200519	upada	2026-08-21 00:00:00+00	816	816	2026-08-26 09:53:34.497+00	7.00	taka_bale	meters	\N	\N
db6a0be9-6d32-419e-b446-352b37cf330b	475970	SUIT DUPATTA	2026-08-25 00:00:00+00	96	0	2026-08-27 08:26:11.131+00	\N	\N	pieces	\N	\N
ec2ac0d3-bf12-4aa7-8094-fb39bc4b9490	475971	SUIT DUPATTA	2026-08-25 00:00:00+00	96	0	2026-08-27 08:26:41.698+00	\N	\N	pieces	\N	\N
de4cfa0c-25cd-416c-ac8f-5fa465f30325	466369	platinum creap	2026-08-04 00:00:00+00	861	390	2026-08-28 11:31:36.825+00	\N	\N	meters	prakash	2174
63aac2a0-a121-45ca-a3c8-4c37096c2e64	4199871	ORGANZA 21GM	2026-08-12 00:00:00+00	1216	1216	2026-08-27 08:27:39.451+00	\N	\N	meters	\N	\N
32bbce39-4929-43ac-a6fb-d2b39428e5d4	4200518	upada	2026-08-18 00:00:00+00	788	0	2026-08-27 11:55:38.357+00	\N	\N	meters	henit fashion	983
8c6b6208-537e-4258-a019-6ec613018ddd	4200520	upada	2026-08-18 00:00:00+00	850	850	2026-08-27 11:54:35.33+00	\N	\N	meters	henit fashion	982
004fd39c-a9b1-441b-87bd-fc1ee6250684	4200934	chinon chiffon	2026-08-21 00:00:00+00	580	0	2026-08-27 12:03:14.532+00	\N	\N	meters	henit	1009
7f0da3d6-a951-475e-91e5-24d5b83c4928	4200935	chinon chiffon	2026-08-21 00:00:00+00	672	0	2026-08-27 12:04:05.027+00	\N	\N	meters	henit	1008
50da2003-6e4a-4bb5-91f9-20a41c9bb09c	4199017	natural creap	2026-08-10 00:00:00+00	772	0	2026-08-27 12:09:15.352+00	\N	\N	meters	henit	890
f3a1d5cd-8f00-4207-9e38-19366cd3cdb2	4199016	natural creap	2026-08-10 00:00:00+00	663	0	2026-08-27 12:20:48.099+00	\N	\N	meters	henit	892
5ddf5f94-31d6-406a-9f4c-62d235f775ee	4199018	natural creap	2026-08-10 00:00:00+00	652	0	2026-08-27 12:23:35.968+00	\N	\N	meters	henit	888
5014172d-1e91-4f3b-89fa-a99f1fda1b3a	4199766	chinon chiffon	2026-08-15 00:00:00+00	794	0	2026-08-27 12:25:18.347+00	\N	\N	meters	henit	919
bb93abc6-8f9b-4f49-84c3-2b13ce430c7f	4199767	chinon chiffon	2026-08-15 00:00:00+00	792	0	2026-08-27 12:26:11.009+00	\N	\N	meters	henit	920
85c02ef3-7234-49aa-afdf-41e85a2fd8a3	4199769	chinon chiffon	2026-08-15 00:00:00+00	823	0	2026-08-27 12:27:09.004+00	\N	\N	meters	henit	921
a264b89d-5377-43aa-8a86-4b50b2a43d36	4199768	chinon chiffon	2026-08-15 00:00:00+00	795	0	2026-08-27 12:28:06.861+00	\N	\N	meters	henit	922
be14a50f-0ae7-4abe-98fc-828c0288ae0c	4199770	chinon chiffon	2026-08-15 00:00:00+00	783	0	2026-08-27 12:29:32.402+00	\N	\N	meters	henit	923
580acf5b-4847-4d9f-ba71-cefd122383c3	4199212	chinon chiffon	2026-08-12 00:00:00+00	697	0	2026-08-27 12:34:14.42+00	\N	\N	meters	gauransh	157
193cf7ff-a552-4410-a4e8-81c2a20006c3	4199213	chinon chiffon	2026-08-12 00:00:00+00	648	0	2026-08-27 12:35:15.737+00	\N	\N	meters	henit	158
0571d666-3f08-4b57-a5a1-98991316c514	4199214	chinon chiffon	2026-08-12 00:00:00+00	695	0	2026-08-27 12:35:55.833+00	\N	\N	meters	gauransh	156
df4598c8-bc3e-4023-b285-91edd0604869	4199215	chinon chiffon	2026-08-12 00:00:00+00	913	0	2026-08-27 12:36:47.089+00	\N	\N	meters	gauransh	155
eab57bc7-b16e-4c37-b53e-5b9539b21dc9	4199216	chinon chiffon	2026-08-12 00:00:00+00	662	0	2026-08-27 12:37:17.771+00	\N	\N	meters	gauransh	154
1eb88349-699b-4be0-8cbc-234b84058624	131719	organza	2026-08-03 00:00:00+00	2180	2180	2026-08-28 10:49:48.467+00	\N	\N	meters	ssbr	2768
a6c2ff67-2eb3-456c-bbdf-2088a3b497d5	4200004	natural creap	2026-08-16 00:00:00+00	740	683	2026-08-27 12:06:10.304+00	\N	\N	meters	gauransh	168
f463ddda-41ca-4ea4-b16c-f1fc2ce635ff	SRTB4193116	NATURAL CRAPE	2026-07-05 00:00:00+00	521	521	2026-08-28 12:49:01.381+00	\N	\N	meters	HENIT FASHIONS LLP	579
e79a9044-c472-4c6b-854e-1579a36bd12f	SRTB4193119	NATURAL CRAPE	2026-07-05 00:00:00+00	692	692	2026-08-28 12:55:50.31+00	\N	\N	meters	HENIT FASHIONS LLP	580
37c1e75c-962d-4460-af32-c38598176246	SRTB4193120	NATURAL CRAPE	2026-07-05 00:00:00+00	627	627	2026-08-28 13:03:03.688+00	\N	\N	meters	HENIT F	584
320539e8-6424-43fa-a4ad-fc85d619a962	4199015	natural creap	2026-08-10 00:00:00+00	671	448	2026-08-27 12:22:04.492+00	\N	\N	meters	henit	893
ea39f3f6-1081-4471-bf6b-401dcfe845fc	SRTB4193117	NATURAL CRAPE	2026-07-05 00:00:00+00	671	0	2026-08-28 12:58:12.629+00	\N	\N	meters	HENIT FASHIONS LLP	581
7a59e750-27fa-4543-9092-ff8bd83f0733	SRTB4193118	NATURAL CRAPE	2026-07-05 00:00:00+00	627	0	2026-08-28 13:01:02.103+00	\N	\N	meters	HENIT FASHIONS	582
e4a7c1a9-9c35-40d1-a767-07aef4f211f5	SRTB4193374	UPADA	2026-07-14 00:00:00+00	762	762	2026-08-28 13:12:52.205+00	\N	\N	meters	HENIT F	586
69faec11-5723-467a-ad8a-dcde84e69c77	SRTB4193373	NATURAL CRAPE	2026-07-14 00:00:00+00	678	0	2026-08-28 13:05:11.1+00	\N	\N	meters	HENIT F	588
f52d695e-788f-4d1e-ae46-36c582135aac	SRTB4193372	UPADA	2026-07-14 00:00:00+00	838	838	2026-08-28 13:14:45.659+00	\N	\N	meters	HENIT F	587
b93a4925-416d-4762-8a3c-46aaae0a1f78	SRTB4193371	NATURAL CRAPE	2026-07-14 00:00:00+00	701	440	2026-08-28 13:06:39.162+00	\N	\N	meters	HENIT F	589
325ad468-ea9a-41fd-bc11-90e80adb67d4	SRTB4192581	CHINON CHIFFON	2026-07-14 00:00:00+00	765	0	2026-08-28 13:24:35.501+00	\N	\N	meters	HENIT F	538
3e4025ee-d6bd-4a0b-814f-db0fa0879d12	SRTB4193375	BATATA SATIN	2026-07-14 00:00:00+00	623	100	2026-08-28 13:16:41.429+00	\N	\N	meters	HENIT F	593
4b52bd38-c06c-4cdb-8bfe-ca66fe2d9a27	SRTB4192580	CHINNON CHIFFON	2026-06-29 00:00:00+00	818	818	2026-08-28 13:20:57.956+00	\N	\N	meters	HENIT F	537
567ceba5-b638-4a4e-8ddc-f17c8421edb3	SRTB4192583	CHINON CHIFFON	2026-07-14 00:00:00+00	760	760	2026-08-28 13:26:17.952+00	\N	\N	meters	HENIT F	539
a8d8a53f-26fc-4e2b-a09c-c31513f07752	SRTB4192582	CHINON CHIFFON	2026-07-14 00:00:00+00	850	850	2026-08-28 13:28:03.877+00	\N	\N	meters	HENIT F	540
ae3bc9b5-9023-4e62-b673-149d0af5e50a	SRTB4192579	CHINON CHIFFON	2026-07-14 00:00:00+00	879	879	2026-08-28 13:29:53.632+00	\N	\N	meters	HENIT F	541
e73fb51f-2ae0-4334-b2a7-697ed7df2380	SRTB4194034	GOLD CRAPE	2026-07-15 00:00:00+00	705	251	2026-08-28 13:34:51.719+00	\N	\N	meters	GAURANSH	114
e7501cdd-558d-478e-8677-709c12c9f70a	SRTB4194038	GOLD CRAPE	2026-07-15 00:00:00+00	690	690	2026-08-28 13:36:07.841+00	\N	\N	meters	GAURANSH	115
68a76315-3da9-4496-b089-823774d5b0be	SRTB4194036	GOLD CRAPE	2026-07-15 00:00:00+00	723	723	2026-08-28 13:37:19.248+00	\N	\N	meters	GAURANSH	116
4473d8bb-8e48-4d16-82fc-ee131d28c330	SRTB4194037	GOLD CRAPE	2026-07-15 00:00:00+00	664	664	2026-08-28 13:38:38.354+00	\N	\N	meters	GAURANSH	117
b3054c9c-de1a-41bc-aca2-73d3fe239e31	SRTB4194039	GOLD CRAPE	2026-07-15 00:00:00+00	686	686	2026-08-28 13:40:14.006+00	\N	\N	meters	GAURANSH	118
ac8f63c4-dd3b-4d20-b775-ebd514cc2508	4199014	natural creap	2026-08-10 00:00:00+00	697	697	2026-08-27 12:08:07.123+00	\N	\N	meters	henit	889
58ffe687-00e9-49ce-92d9-c94ace3cbab9	133683	chinon chiffon	2026-08-17 00:00:00+00	3862	2056	2026-08-26 09:29:59.144+00	40.00	taka_bale	meters	mai tex	854
6918dd3e-2484-45af-810c-d9460bbae82d	4199013	natural creap	2026-08-10 00:00:00+00	682	681	2026-08-27 12:20:12.433+00	\N	\N	meters	henit	891
b8f403cd-f462-42fd-a385-fea3bc672992	4200000	natural creap	2026-08-16 00:00:00+00	656	419	2026-08-27 12:05:15.866+00	\N	\N	meters	gauransh	167
bf50f300-e7b6-4b97-87ae-7af15ac04faa	470824	upada	2026-08-25 00:00:00+00	2766	635	2026-08-27 08:24:38.201+00	4.00	taka_bale	meters	meena textiles	239
9a082c90-c3f0-44f0-9295-6658d46be864	SRTB4194035	GOLD CRAPE	2026-07-15 00:00:00+00	700	700	2026-08-28 13:32:51.943+00	\N	\N	meters	GAURANSH TEXS LLP	113
4e53ecc1-5ada-4622-af5a-cb7991fbfe54	SRTB4194040	GOLD CRAPE	2026-07-15 00:00:00+00	703	703	2026-08-28 13:41:25.646+00	\N	\N	meters	GAURANSH	119
a79f5946-d096-4268-8044-0f7ef86d8f61	461004	chinon chiffon	2026-06-29 00:00:00+00	2476	821	2026-09-02 13:27:39.122+00	\N	\N	meters	parkash tex weaves	1674
96fcb26c-4fba-473c-8394-81a52f307a53	458044	natural creap	2026-06-12 00:00:00+00	2474	2474	2026-09-02 13:31:24.084+00	\N	\N	meters	prakash tex wevaes	1334
4695911a-6319-46b1-a020-5415c289c312	459563	natural creap	2026-06-21 00:00:00+00	2380	2380	2026-09-02 13:42:45.298+00	\N	\N	meters	prakash tex weaves	1507
cf91b21b-ffb0-4000-b6dd-39134a9593eb	460274	natural creap	2026-06-24 00:00:00+00	2456	2455	2026-09-02 13:48:43.883+00	\N	\N	meters	prakash tex weaves	1580
fc324697-6b66-4fea-9386-0b2c93445d4b	467946	creap	2026-08-11 00:00:00+00	822	822	2026-09-02 14:06:13.052+00	\N	\N	meters	prakash tex weaves	2325
d5e9fb79-bee6-4b62-81ee-71708541cde7	461366	creap	2026-06-30 00:00:00+00	2522	2522	2026-09-02 14:09:00.762+00	\N	\N	meters	prakash tex weaves	1714
73b9dc0f-6c51-44df-8590-d36b4c3b4f24	435	NATURAL CRAPE	2026-09-01 00:00:00+00	1514	1514	2026-09-07 08:54:43.168+00	\N	\N	meters	PRAKASH TEX WEAVES	2848
b1fa53f2-4937-429d-ad51-753af2216275	474041	NATURAL CRAPE	2026-09-08 00:00:00+00	1976	0	2026-09-08 10:41:10.771+00	\N	\N	meters	MEENA TEXTILES	GST/26-27/0264
70252a51-d1e4-4817-b745-bb4878e8bf0a	SRTB4204692	NATURAL CRAPE	2026-09-08 00:00:00+00	653	0	2026-09-08 10:42:51.736+00	\N	\N	meters	HENIT FASHIONS LLP	1173
6aeeb787-a854-40e2-aa28-33ad26d3241e	SRTB4204693	NATURAL CRAPE	2026-09-08 00:00:00+00	606	0	2026-09-08 10:44:41.78+00	\N	\N	meters	HENIT FASHIONS LLP	1174
1e5a67d5-7740-4ef1-ac71-7cbb3088f234	SRTB4204694	NATURAL CRAPE	2026-09-08 00:00:00+00	615	0	2026-09-08 10:46:13.373+00	\N	\N	meters	HENIT FASHIONS LLP	1175
aacea357-857d-4293-9cfb-65a21bd4e18e	SRTB4204695	NATURAL CRAPE	2026-09-08 00:00:00+00	695	0	2026-09-08 10:47:47.624+00	\N	\N	meters	HENIT FASHIONS LLP	1176
95089ebe-5bb7-408d-8791-e0b9e6a4745d	SRTB4203966	UPADA	2026-09-08 00:00:00+00	830	0	2026-09-08 12:16:06.406+00	\N	\N	meters	HENIT FASHIONS LLP	1135
\.


--
-- Name: outbound_entries outbound_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.outbound_entries
    ADD CONSTRAINT outbound_entries_pkey PRIMARY KEY (id);


--
-- Name: parcels parcels_gr_number_key; Type: CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.parcels
    ADD CONSTRAINT parcels_gr_number_key UNIQUE (gr_number);


--
-- Name: parcels parcels_pkey; Type: CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.parcels
    ADD CONSTRAINT parcels_pkey PRIMARY KEY (id);


--
-- Name: idx_outbound_parcel; Type: INDEX; Schema: public; Owner: lottracker
--

CREATE INDEX idx_outbound_parcel ON public.outbound_entries USING btree (parcel_id);


--
-- Name: outbound_entries outbound_entries_parcel_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.outbound_entries
    ADD CONSTRAINT outbound_entries_parcel_id_fkey FOREIGN KEY (parcel_id) REFERENCES public.parcels(id);


--
-- PostgreSQL database dump complete
--

\unrestrict J2mV5xra480gXrcZHmVIAvruGkOkUbR9X6FphYTcBpXz9rZoPjaI7kXJ9tPbLwA


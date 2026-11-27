--
-- PostgreSQL database dump
--

\restrict ohLFM3fbn53lHUrR31BSqwYTHVqOXKyfgELuEFtewNGsfkrx2w2paTiUMsyGbhi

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
    quantity_sold integer NOT NULL,
    sold_date timestamp with time zone DEFAULT now() NOT NULL,
    buyer_ref text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    voided_at timestamp with time zone,
    CONSTRAINT outbound_entries_quantity_sold_check CHECK ((quantity_sold > 0))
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
5054d570-c15e-4c31-986f-65f2c298258c	58ffe687-00e9-49ce-92d9-c94ace3cbab9	753	2026-08-26 09:35:31.684+00	shanti saree 210	2026-08-26 09:35:31.684+00	\N
ea034ba4-cfde-4dea-b3f0-7b7a40b1f6ec	1a12002b-0865-453e-a994-404ada6156e9	816	2026-08-26 09:54:08.177+00	sv creations 220	2026-08-26 09:54:08.177+00	\N
31958569-6af6-48bc-8ca0-5dad816e6409	58ffe687-00e9-49ce-92d9-c94ace3cbab9	500	2026-08-26 12:10:26.001+00	sv creations 229	2026-08-26 12:10:26.001+00	2026-08-26 12:10:57.46+00
16a1f3e4-15c8-467d-8a1f-c4ebd4ffd8c5	63aac2a0-a121-45ca-a3c8-4c37096c2e64	809	2026-08-27 08:32:27.016+00	\N	2026-08-27 08:32:27.016+00	\N
2ed28f28-3da0-43a2-8cd1-4ca41b2b55dd	63aac2a0-a121-45ca-a3c8-4c37096c2e64	407	2026-08-27 08:33:03.724+00	ruby fashion 201	2026-08-27 08:33:03.724+00	\N
af1595b2-703b-4ea9-a377-5ad809cc4781	8c6b6208-537e-4258-a019-6ec613018ddd	850	2026-08-27 11:56:37.073+00	neelima sales 219	2026-08-27 11:56:37.073+00	\N
\.


--
-- Data for Name: parcels; Type: TABLE DATA; Schema: public; Owner: lottracker
--

COPY public.parcels (id, gr_number, item_description, received_date, quantity_in, quantity_sold, created_at, unit_quantity, quantity_unit, primary_unit, party_name, bill_number) FROM stdin;
1a12002b-0865-453e-a994-404ada6156e9	4200519	upada	2026-08-21 00:00:00+00	816	816	2026-08-26 09:53:34.497+00	7.00	taka_bale	meters	\N	\N
58ffe687-00e9-49ce-92d9-c94ace3cbab9	133683	chinon chiffon	2026-08-17 00:00:00+00	3862	753	2026-08-26 09:29:59.144+00	40.00	taka_bale	meters	\N	\N
bf50f300-e7b6-4b97-87ae-7af15ac04faa	470824	upada	2026-08-25 00:00:00+00	2766	0	2026-08-27 08:24:38.201+00	4.00	taka_bale	meters	\N	\N
db6a0be9-6d32-419e-b446-352b37cf330b	475970	SUIT DUPATTA	2026-08-25 00:00:00+00	96	0	2026-08-27 08:26:11.131+00	\N	\N	pieces	\N	\N
ec2ac0d3-bf12-4aa7-8094-fb39bc4b9490	475971	SUIT DUPATTA	2026-08-25 00:00:00+00	96	0	2026-08-27 08:26:41.698+00	\N	\N	pieces	\N	\N
104ebf01-db8e-4cac-ac64-9c402985cb80	468754	natural creap	2026-08-15 00:00:00+00	3283	0	2026-08-27 08:29:30.134+00	36.00	taka_bale	meters	\N	\N
63aac2a0-a121-45ca-a3c8-4c37096c2e64	4199871	ORGANZA 21GM	2026-08-12 00:00:00+00	1216	1216	2026-08-27 08:27:39.451+00	\N	\N	meters	\N	\N
32bbce39-4929-43ac-a6fb-d2b39428e5d4	4200518	upada	2026-08-18 00:00:00+00	788	0	2026-08-27 11:55:38.357+00	\N	\N	meters	henit fashion	983
8c6b6208-537e-4258-a019-6ec613018ddd	4200520	upada	2026-08-18 00:00:00+00	850	850	2026-08-27 11:54:35.33+00	\N	\N	meters	henit fashion	982
004fd39c-a9b1-441b-87bd-fc1ee6250684	4200934	chinon chiffon	2026-08-21 00:00:00+00	580	0	2026-08-27 12:03:14.532+00	\N	\N	meters	henit	1009
7f0da3d6-a951-475e-91e5-24d5b83c4928	4200935	chinon chiffon	2026-08-21 00:00:00+00	672	0	2026-08-27 12:04:05.027+00	\N	\N	meters	henit	1008
b8f403cd-f462-42fd-a385-fea3bc672992	4200000	natural creap	2026-08-16 00:00:00+00	656	0	2026-08-27 12:05:15.866+00	\N	\N	meters	gauransh	167
a6c2ff67-2eb3-456c-bbdf-2088a3b497d5	4200004	natural creap	2026-08-16 00:00:00+00	740	0	2026-08-27 12:06:10.304+00	\N	\N	meters	gauransh	168
50da2003-6e4a-4bb5-91f9-20a41c9bb09c	4199017	natural creap	2026-08-10 00:00:00+00	772	0	2026-08-27 12:09:15.352+00	\N	\N	meters	henit	890
ac8f63c4-dd3b-4d20-b775-ebd514cc2508	4199014	natural creap	2026-08-10 00:00:00+00	697	0	2026-08-27 12:08:07.123+00	\N	\N	meters	henit	889
6918dd3e-2484-45af-810c-d9460bbae82d	4199013	henit	2026-08-10 00:00:00+00	682	0	2026-08-27 12:20:12.433+00	\N	\N	meters	henit	891
f3a1d5cd-8f00-4207-9e38-19366cd3cdb2	4199016	natural creap	2026-08-10 00:00:00+00	663	0	2026-08-27 12:20:48.099+00	\N	\N	meters	henit	892
320539e8-6424-43fa-a4ad-fc85d619a962	4199015	natural creap	2026-08-10 00:00:00+00	671	0	2026-08-27 12:22:04.492+00	\N	\N	meters	henit	893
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

\unrestrict ohLFM3fbn53lHUrR31BSqwYTHVqOXKyfgELuEFtewNGsfkrx2w2paTiUMsyGbhi


import { useState, useRef } from "react";
import { localAxios, ipAxios, cloudAxios } from "../api/axios";

const axios = [localAxios, ipAxios, cloudAxios][0];

function AssignPage() {


  return (
    <div>
      <h2>Speech-to-Text Test</h2>
      <div>
        <h3>Transcript:</h3>
        <div>{transcript}</div>
      </div>
    </div>
  );
}

export default AssignPage;